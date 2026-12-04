import { describe, it, expect } from 'vitest';
import { getSqlJs } from '../electron/db/connection';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  getSchemaVersion,
  MIGRATIONS,
  runMigrations,
} from '../electron/db/migrations';

describe('SQLite migrations', () => {
  it('applies all migrations cleanly and is idempotent on re-run', async () => {
    const sql = await getSqlJs();
    const db = new sql.Database();
    try {
      expect(getSchemaVersion(db)).toBe(0);

      const firstRun = runMigrations(db);
      expect(firstRun).toBe(MIGRATIONS.length);
      expect(getSchemaVersion(db)).toBe(MIGRATIONS[MIGRATIONS.length - 1].version);

      const secondRun = runMigrations(db);
      expect(secondRun).toBe(0);

      const catCount = Number(
        db.exec('SELECT COUNT(*) FROM categories')[0]?.values[0]?.[0] ?? 0,
      );
      const accCount = Number(
        db.exec('SELECT COUNT(*) FROM accounts')[0]?.values[0]?.[0] ?? 0,
      );
      expect(catCount).toBe(DEFAULT_CATEGORIES.length);
      expect(accCount).toBe(DEFAULT_ACCOUNTS.length);
    } finally {
      db.close();
    }
  });
});
