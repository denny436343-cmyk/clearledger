import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, expect } from 'vitest';
import { DatabaseConnection } from '../electron/db/connection';
import { LedgerRepository } from '../electron/db/repository';

const tempDirs: string[] = [];

async function createTestRepo(): Promise<{
  conn: DatabaseConnection;
  repo: LedgerRepository;
}> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearledger-repo-'));
  tempDirs.push(dir);
  const conn = await DatabaseConnection.open(path.join(dir, 'test.db'));
  return { conn, repo: new LedgerRepository(conn) };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('LedgerRepository integration', () => {
  it('reconciles account balances across income, expenses, and transfers', async () => {
    const { conn, repo } = await createTestRepo();
    try {
      const checking = repo.createAccount({
        name: 'Operating Checking',
        type: 'checking',
        openingBalanceCents: 100000,
      });
      const savings = repo.createAccount({
        name: 'Reserve Savings',
        type: 'savings',
        openingBalanceCents: 50000,
      });
      const groceries = repo.listCategories().find((c) => c.name === 'Groceries')!;
      const salary = repo.listCategories().find((c) => c.name === 'Salary')!;

      repo.createTransaction({
        accountId: checking.id,
        categoryId: salary.id,
        type: 'income',
        amountCents: 200000,
        date: '2026-08-01',
        payee: 'Employer',
      });
      repo.createTransaction({
        accountId: checking.id,
        categoryId: groceries.id,
        type: 'expense',
        amountCents: 35000,
        date: '2026-08-05',
        payee: 'Market',
      });
      repo.createTransaction({
        accountId: checking.id,
        type: 'transfer',
        transferAccountId: savings.id,
        amountCents: 40000,
        date: '2026-08-10',
        payee: 'Savings Transfer',
      });

      const updatedChecking = repo.getAccountById(checking.id)!;
      const updatedSavings = repo.getAccountById(savings.id)!;

      // 1000 + 2000 - 350 - 400 = 2250.00
      expect(updatedChecking.balanceCents).toBe(225000);
      // 500 + 400 = 900.00
      expect(updatedSavings.balanceCents).toBe(90000);

      // Cannot delete an account that still has transactions
      expect(() => repo.deleteAccount(checking.id)).toThrow(/Cannot delete/);
    } finally {
      conn.close();
    }
  });

  it('computes overview KPIs, 6-month cash flow, category breakdown, and budget pulse', async () => {
    const { conn, repo } = await createTestRepo();
    try {
      const checking = repo.listAccounts()[0];
      const dining = repo.listCategories().find((c) => c.name === 'Dining')!;
      const groceries = repo.listCategories().find((c) => c.name === 'Groceries')!;
      const salary = repo.listCategories().find((c) => c.name === 'Salary')!;

      // Previous month (2026-07)
      repo.createTransaction({
        accountId: checking.id,
        categoryId: salary.id,
        type: 'income',
        amountCents: 400000,
        date: '2026-07-01',
        payee: 'Payroll',
      });
      repo.createTransaction({
        accountId: checking.id,
        categoryId: groceries.id,
        type: 'expense',
        amountCents: 50000,
        date: '2026-07-10',
        payee: 'Grocer',
      });

      // Target month (2026-08)
      repo.createTransaction({
        accountId: checking.id,
        categoryId: salary.id,
        type: 'income',
        amountCents: 500000,
        date: '2026-08-01',
        payee: 'Payroll',
      });
      repo.createTransaction({
        accountId: checking.id,
        categoryId: groceries.id,
        type: 'expense',
        amountCents: 60000,
        date: '2026-08-04',
        payee: 'Trader Joe',
      });
      repo.createTransaction({
        accountId: checking.id,
        categoryId: dining.id,
        type: 'expense',
        amountCents: 40000,
        date: '2026-08-12',
        payee: 'Bistro',
      });

      repo.upsertBudget({ categoryId: groceries.id, month: '2026-08', limitCents: 80000 });
      repo.upsertBudget({ categoryId: dining.id, month: '2026-08', limitCents: 30000 });

      const overview = repo.getOverview('2026-08');
      expect(overview.kpis.monthlyIncomeCents).toBe(500000);
      expect(overview.kpis.monthlyExpenseCents).toBe(100000);
      expect(overview.kpis.monthlyNetCents).toBe(400000);
      expect(overview.kpis.savingsRatePct).toBe(80);
      expect(overview.kpis.incomeDeltaPct).toBe(25);
      expect(overview.kpis.expenseDeltaPct).toBe(100);

      expect(overview.cashFlow).toHaveLength(6);
      expect(overview.cashFlow[4].month).toBe('2026-07');
      expect(overview.cashFlow[5].month).toBe('2026-08');
      expect(overview.cashFlow[5].netCents).toBe(400000);

      expect(overview.categoryBreakdown).toHaveLength(2);
      expect(overview.categoryBreakdown[0].categoryName).toBe('Groceries');
      expect(overview.categoryBreakdown[0].sharePct).toBe(60);

      // Dining is 400 / 300 = 133.3% so it sorts first in Budget Pulse
      expect(overview.budgetPulse[0].categoryName).toBe('Dining');
      expect(overview.budgetPulse[0].percentUsed).toBeCloseTo(133.3, 1);

      // Copy budgets to 2026-09
      const copied = repo.copyPreviousBudgets('2026-09');
      expect(copied).toBe(2);
      expect(repo.listBudgets('2026-09')).toHaveLength(2);
    } finally {
      conn.close();
    }
  });

  it('filters and searches ledger transactions accurately and persists settings', async () => {
    const { conn, repo } = await createTestRepo();
    try {
      const res = repo.seedSampleData('2026-08');
      expect(res.transactionsCreated).toBeGreaterThan(50);
      expect(res.budgetsCreated).toBeGreaterThan(20);

      const coffee = repo.listTransactions({ search: 'bistro' });
      expect(coffee.length).toBeGreaterThan(0);
      expect(coffee.every((t) => t.payee.toLowerCase().includes('bistro'))).toBe(true);

      const pending = repo.listTransactions({ status: 'pending' });
      expect(pending.every((t) => t.status === 'pending')).toBe(true);

      const updated = repo.updateSettings({
        currency: 'INR',
        theme: 'dark',
        dateFormat: 'DD/MM/YYYY',
      });
      expect(updated.currency).toBe('INR');
      expect(updated.theme).toBe('dark');
      expect(updated.dateFormat).toBe('DD/MM/YYYY');
      expect(repo.listAccounts().every((a) => a.currency === 'INR')).toBe(true);
    } finally {
      conn.close();
    }
  });
});
