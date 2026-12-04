import type { Database } from 'sql.js';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database) => void;
}

export const DEFAULT_CATEGORIES: Array<{
  name: string;
  kind: 'expense' | 'income' | 'transfer';
  color: string;
  icon: string;
}> = [
  { name: 'Housing', kind: 'expense', color: '#0f766e', icon: 'home' },
  { name: 'Groceries', kind: 'expense', color: '#15803d', icon: 'shopping-cart' },
  { name: 'Dining', kind: 'expense', color: '#d97706', icon: 'utensils' },
  { name: 'Transportation', kind: 'expense', color: '#2563eb', icon: 'car' },
  { name: 'Utilities', kind: 'expense', color: '#0891b2', icon: 'zap' },
  { name: 'Healthcare', kind: 'expense', color: '#dc2626', icon: 'heart-pulse' },
  { name: 'Entertainment', kind: 'expense', color: '#ea580c', icon: 'film' },
  { name: 'Shopping', kind: 'expense', color: '#db2777', icon: 'shopping-bag' },
  { name: 'Subscriptions', kind: 'expense', color: '#4f46e5', icon: 'repeat' },
  { name: 'Travel', kind: 'expense', color: '#0284c7', icon: 'plane' },
  { name: 'Salary', kind: 'income', color: '#059669', icon: 'briefcase' },
  { name: 'Freelance', kind: 'income', color: '#0d9488', icon: 'laptop' },
  { name: 'Investments', kind: 'income', color: '#16a34a', icon: 'trending-up' },
  { name: 'Other Income', kind: 'income', color: '#65a30d', icon: 'coins' },
];

export const DEFAULT_ACCOUNTS: Array<{
  name: string;
  type: 'checking' | 'savings' | 'credit' | 'cash' | 'investment';
  institution: string;
  currency: string;
  openingBalanceCents: number;
}> = [
  {
    name: 'Main Checking',
    type: 'checking',
    institution: 'Primary Bank',
    currency: 'USD',
    openingBalanceCents: 0,
  },
  {
    name: 'High-Yield Savings',
    type: 'savings',
    institution: 'Primary Bank',
    currency: 'USD',
    openingBalanceCents: 0,
  },
  {
    name: 'Everyday Credit',
    type: 'credit',
    institution: 'Card Issuer',
    currency: 'USD',
    openingBalanceCents: 0,
  },
];

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    up: (db: Database) => {
      db.run(`
        CREATE TABLE IF NOT EXISTS accounts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          type TEXT NOT NULL CHECK(type IN ('checking', 'savings', 'credit', 'cash', 'investment')),
          institution TEXT NOT NULL DEFAULT '',
          currency TEXT NOT NULL DEFAULT 'USD',
          opening_balance_cents INTEGER NOT NULL DEFAULT 0,
          archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK(kind IN ('expense', 'income', 'transfer')),
          color TEXT NOT NULL DEFAULT '#0f766e',
          icon TEXT NOT NULL DEFAULT 'tag',
          archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          UNIQUE(name, kind)
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(type IN ('expense', 'income', 'transfer')),
          amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
          date TEXT NOT NULL,
          payee TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'cleared' CHECK(status IN ('cleared', 'pending')),
          transfer_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS budgets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
          month TEXT NOT NULL,
          limit_cents INTEGER NOT NULL CHECK(limit_cents >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(category_id, month)
        );

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC);
        CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);
        CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
        CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
        CREATE INDEX IF NOT EXISTS idx_budgets_month ON budgets(month);
      `);
    },
  },
  {
    version: 2,
    name: '002_default_seed',
    up: (db: Database) => {
      const now = new Date().toISOString();

      const catCount = Number(
        db.exec('SELECT COUNT(*) FROM categories')[0]?.values[0]?.[0] ?? 0,
      );
      if (catCount === 0) {
        const stmt = db.prepare(
          'INSERT INTO categories (name, kind, color, icon, archived, created_at) VALUES (?, ?, ?, ?, 0, ?)',
        );
        try {
          for (const cat of DEFAULT_CATEGORIES) {
            stmt.run([cat.name, cat.kind, cat.color, cat.icon, now]);
          }
        } finally {
          stmt.free();
        }
      }

      const accCount = Number(
        db.exec('SELECT COUNT(*) FROM accounts')[0]?.values[0]?.[0] ?? 0,
      );
      if (accCount === 0) {
        const stmt = db.prepare(
          'INSERT INTO accounts (name, type, institution, currency, opening_balance_cents, archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
        );
        try {
          for (const acc of DEFAULT_ACCOUNTS) {
            stmt.run([
              acc.name,
              acc.type,
              acc.institution,
              acc.currency,
              acc.openingBalanceCents,
              now,
              now,
            ]);
          }
        } finally {
          stmt.free();
        }
      }

      const firstAccountId = db.exec('SELECT id FROM accounts ORDER BY id ASC LIMIT 1')[0]
        ?.values[0]?.[0];

      const defaults: Array<[string, string]> = [
        ['currency', 'USD'],
        ['theme', 'system'],
        ['dateFormat', 'YYYY-MM-DD'],
        ['defaultAccountId', firstAccountId ? String(firstAccountId) : ''],
      ];

      const settingStmt = db.prepare(
        'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
      );
      try {
        for (const [k, v] of defaults) {
          settingStmt.run([k, v]);
        }
      } finally {
        settingStmt.free();
      }
    },
  },
];

export function getSchemaVersion(db: Database): number {
  const exists = db.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'",
  );
  if (!exists[0]?.values.length) {
    return 0;
  }
  const result = db.exec('SELECT COALESCE(MAX(version), 0) FROM schema_migrations');
  return Number(result[0]?.values[0]?.[0] ?? 0);
}

export function runMigrations(db: Database): number {
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.exec('SELECT version FROM schema_migrations');
  const applied = new Set<number>(
    (appliedRows[0]?.values ?? []).map((row) => Number(row[0])),
  );

  let ran = 0;
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue;
    }
    db.run('BEGIN TRANSACTION;');
    try {
      migration.up(db);
      db.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.name, new Date().toISOString()],
      );
      db.run('COMMIT;');
      ran += 1;
    } catch (err) {
      db.run('ROLLBACK;');
      throw err;
    }
  }
  return ran;
}
