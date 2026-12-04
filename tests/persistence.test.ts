import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, expect } from 'vitest';
import { DatabaseConnection } from '../electron/db/connection';
import { LedgerRepository } from '../electron/db/repository';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearledger-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('DatabaseConnection atomic persistence & backup/restore', () => {
  it('persists atomically to disk and survives reopen', async () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, 'clearledger.db');

    const conn1 = await DatabaseConnection.open(dbPath);
    const repo1 = new LedgerRepository(conn1);
    const accounts = repo1.listAccounts();
    repo1.createTransaction({
      accountId: accounts[0].id,
      type: 'expense',
      amountCents: 4250,
      date: '2026-06-12',
      payee: 'Corner Roasters',
      notes: 'Coffee beans',
    });
    conn1.close();

    // Verify no stale tmp files remain
    const files = fs.readdirSync(dir);
    expect(files).toEqual(['clearledger.db']);

    // Reopen and verify data survived
    const conn2 = await DatabaseConnection.open(dbPath);
    const repo2 = new LedgerRepository(conn2);
    const list = repo2.listTransactions();
    expect(list).toHaveLength(1);
    expect(list[0].payee).toBe('Corner Roasters');
    expect(list[0].amountCents).toBe(4250);
    conn2.close();
  });

  it('backs up and restores a valid SQLite database and rejects invalid files', async () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, 'active.db');
    const backupPath = path.join(dir, 'snapshot.db');
    const badFilePath = path.join(dir, 'corrupt.db');

    const conn = await DatabaseConnection.open(dbPath);
    try {
      const repo = new LedgerRepository(conn);
      const checking = repo.listAccounts()[0];

      repo.createTransaction({
        accountId: checking.id,
        type: 'income',
        amountCents: 250000,
        date: '2026-05-01',
        payee: 'Client Retainer',
      });

      // Save backup snapshot
      conn.backupTo(backupPath);
      expect(fs.existsSync(backupPath)).toBe(true);

      // Reset wipes the transaction
      conn.reset();
      expect(repo.listTransactions()).toHaveLength(0);

      // Invalid restore fails without clobbering active DB
      fs.writeFileSync(badFilePath, 'this is definitely not a sqlite file'.repeat(10));
      expect(() => conn.restoreFrom(badFilePath)).toThrow(/not a valid SQLite 3/i);
      expect(repo.listTransactions()).toHaveLength(0);

      // Valid restore brings back the backed up transaction
      conn.restoreFrom(backupPath);
      const restored = repo.listTransactions();
      expect(restored).toHaveLength(1);
      expect(restored[0].payee).toBe('Client Retainer');
      expect(restored[0].amountCents).toBe(250000);
    } finally {
      conn.close();
    }
  });
});
