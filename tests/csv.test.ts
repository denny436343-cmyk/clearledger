import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, expect } from 'vitest';
import { parseCsvMatrix, parseTransactionsCsv } from '../electron/db/csv';
import { DatabaseConnection } from '../electron/db/connection';
import { LedgerRepository } from '../electron/db/repository';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('CSV parsing, export, and import', () => {
  it('parses RFC-4180 quoted fields, escaped quotes, and mixed dates', () => {
    const raw = [
      'Date,Description,Amount,Category,Notes',
      '2026-08-03,"Joe\'s ""Best"" Diner",-24.50,Dining,"Lunch, client meeting"',
      '08/15/2026,Acme Payroll,3200.00,Salary,Direct deposit',
      'invalid-date,Broken Row,-10.00,Dining,Should fail',
    ].join('\r\n');

    const matrix = parseCsvMatrix(raw);
    expect(matrix).toHaveLength(4);
    expect(matrix[1][1]).toBe('Joe\'s "Best" Diner');

    const parsed = parseTransactionsCsv(raw);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      date: '2026-08-03',
      payee: 'Joe\'s "Best" Diner',
      type: 'expense',
      amountCents: 2450,
      categoryName: 'Dining',
      notes: 'Lunch, client meeting',
    });
    expect(parsed.rows[1]).toMatchObject({
      date: '2026-08-15',
      payee: 'Acme Payroll',
      type: 'income',
      amountCents: 320000,
    });
  });

  it('round-trips CSV export and import with duplicate skipping and category creation', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearledger-csv-'));
    tempDirs.push(dir);
    const conn = await DatabaseConnection.open(path.join(dir, 'csv.db'));
    try {
      const repo = new LedgerRepository(conn);
      const checking = repo.listAccounts()[0];
      const customCsv = [
        'date,payee,type,amount,category,account,status,notes',
        `2026-09-01,"Blue Bottle, Inc.",expense,-12.75,Specialty Coffee,${checking.name},cleared,"Morning pour-over"`,
        `2026-09-02,Consulting Invoice,income,1500.00,Freelance,${checking.name},pending,Net 15`,
      ].join('\n');

      const first = repo.importCsv(customCsv, checking.id);
      expect(first.imported).toBe(2);
      expect(first.skipped).toBe(0);
      expect(first.errors).toHaveLength(0);

      // Re-importing the exact same CSV skips duplicates cleanly
      const second = repo.importCsv(customCsv, checking.id);
      expect(second.imported).toBe(0);
      expect(second.skipped).toBe(2);

      // Auto-created custom category exists
      const cats = repo.listCategories();
      expect(cats.some((c) => c.name === 'Specialty Coffee')).toBe(true);

      // Exported CSV contains both rows
      const exported = repo.exportCsv();
      expect(exported.count).toBe(2);
      expect(exported.csv).toContain('"Blue Bottle, Inc."');
      expect(exported.csv).toContain('-12.75');
      expect(exported.csv).toContain('1500.00');
    } finally {
      conn.close();
    }
  });
});
