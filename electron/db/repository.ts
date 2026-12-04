import type { BindParams } from 'sql.js';
import type {
  AccountType,
  AccountWithBalance,
  AppSettings,
  BudgetWithActual,
  CashFlowPoint,
  CategoryKind,
  CategorySpendItem,
  CategoryWithStats,
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  CsvImportResult,
  DatabaseInfo,
  OverviewData,
  ThemePreference,
  TransactionFilter,
  TransactionStatus,
  TransactionType,
  TransactionWithRelations,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateTransactionInput,
  UpsertBudgetInput,
} from '../../src/types/domain';
import type { DatabaseConnection } from './connection';
import { getSchemaVersion } from './migrations';
import { parseTransactionsCsv, serializeTransactionsToCsv } from './csv';

type SqlRow = Record<string, unknown>;

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function shiftMonth(month: string, delta: number): string {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const d = new Date(Date.UTC(year, monthIdx + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLabel(month: string): string {
  const [, mStr] = month.split('-');
  const idx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return MONTH_LABELS[idx] ?? month;
}

export function getMonthBounds(month: string): { start: string; end: string } {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return {
    start: `${yStr}-${mStr}-01`,
    end: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  };
}

export class LedgerRepository {
  private conn: DatabaseConnection;

  constructor(conn: DatabaseConnection) {
    this.conn = conn;
  }

  private queryAll(sql: string, params: BindParams = []): SqlRow[] {
    const stmt = this.conn.instance.prepare(sql);
    try {
      stmt.bind(params);
      const rows: SqlRow[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as SqlRow);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  private queryOne(sql: string, params: BindParams = []): SqlRow | null {
    const rows = this.queryAll(sql, params);
    return rows[0] ?? null;
  }

  private runAndPersist(sql: string, params: BindParams = []): number {
    this.conn.instance.run(sql, params);
    const idRow = this.queryOne('SELECT last_insert_rowid() AS id');
    this.conn.persist();
    return Number(idRow?.id ?? 0);
  }

  // ==================== ACCOUNTS ====================

  listAccounts(includeArchived = false): AccountWithBalance[] {
    const where = includeArchived ? '' : 'WHERE a.archived = 0';
    const rows = this.queryAll(`
      SELECT
        a.*,
        a.opening_balance_cents
          + COALESCE((
              SELECT SUM(
                CASE
                  WHEN t.account_id = a.id AND t.type = 'income' THEN t.amount_cents
                  WHEN t.account_id = a.id AND t.type = 'expense' THEN -t.amount_cents
                  WHEN t.account_id = a.id AND t.type = 'transfer' THEN -t.amount_cents
                  WHEN t.transfer_account_id = a.id AND t.type = 'transfer' THEN t.amount_cents
                  ELSE 0
                END
              )
              FROM transactions t
              WHERE t.account_id = a.id OR t.transfer_account_id = a.id
            ), 0) AS balance_cents,
        (
          SELECT COUNT(*)
          FROM transactions t
          WHERE t.account_id = a.id OR t.transfer_account_id = a.id
        ) AS transaction_count
      FROM accounts a
      ${where}
      ORDER BY a.archived ASC, a.id ASC
    `);

    return rows.map((r) => this.mapAccount(r));
  }

  getAccountById(id: number): AccountWithBalance | null {
    const row = this.queryOne(
      `
      SELECT
        a.*,
        a.opening_balance_cents
          + COALESCE((
              SELECT SUM(
                CASE
                  WHEN t.account_id = a.id AND t.type = 'income' THEN t.amount_cents
                  WHEN t.account_id = a.id AND t.type = 'expense' THEN -t.amount_cents
                  WHEN t.account_id = a.id AND t.type = 'transfer' THEN -t.amount_cents
                  WHEN t.transfer_account_id = a.id AND t.type = 'transfer' THEN t.amount_cents
                  ELSE 0
                END
              )
              FROM transactions t
              WHERE t.account_id = a.id OR t.transfer_account_id = a.id
            ), 0) AS balance_cents,
        (
          SELECT COUNT(*)
          FROM transactions t
          WHERE t.account_id = a.id OR t.transfer_account_id = a.id
        ) AS transaction_count
      FROM accounts a
      WHERE a.id = ?
      `,
      [id],
    );
    return row ? this.mapAccount(row) : null;
  }

  createAccount(input: CreateAccountInput): AccountWithBalance {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Account name is required.');
    }
    const now = new Date().toISOString();
    const settings = this.getSettings();
    const id = this.runAndPersist(
      `INSERT INTO accounts (name, type, institution, currency, opening_balance_cents, archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        name,
        input.type,
        (input.institution ?? '').trim(),
        (input.currency ?? settings.currency).trim().toUpperCase(),
        Math.round(input.openingBalanceCents ?? 0),
        now,
        now,
      ],
    );
    const created = this.getAccountById(id);
    if (!created) throw new Error('Failed to load created account.');
    return created;
  }

  updateAccount(input: UpdateAccountInput): AccountWithBalance {
    const existing = this.getAccountById(input.id);
    if (!existing) {
      throw new Error(`Account #${input.id} not found.`);
    }
    const name = input.name !== undefined ? input.name.trim() : existing.name;
    if (!name) {
      throw new Error('Account name cannot be empty.');
    }
    const now = new Date().toISOString();
    this.runAndPersist(
      `UPDATE accounts
       SET name = ?, type = ?, institution = ?, currency = ?, opening_balance_cents = ?, archived = ?, updated_at = ?
       WHERE id = ?`,
      [
        name,
        input.type ?? existing.type,
        input.institution !== undefined ? input.institution.trim() : existing.institution,
        input.currency !== undefined ? input.currency.trim().toUpperCase() : existing.currency,
        input.openingBalanceCents !== undefined
          ? Math.round(input.openingBalanceCents)
          : existing.openingBalanceCents,
        input.archived !== undefined ? (input.archived ? 1 : 0) : existing.archived ? 1 : 0,
        now,
        input.id,
      ],
    );
    const updated = this.getAccountById(input.id);
    if (!updated) throw new Error('Failed to load updated account.');
    return updated;
  }

  deleteAccount(id: number): void {
    const countRow = this.queryOne(
      'SELECT COUNT(*) AS cnt FROM transactions WHERE account_id = ? OR transfer_account_id = ?',
      [id, id],
    );
    if (Number(countRow?.cnt ?? 0) > 0) {
      throw new Error(
        'Cannot delete an account with linked transactions. Archive it or reassign its transactions first.',
      );
    }
    this.runAndPersist('DELETE FROM accounts WHERE id = ?', [id]);
  }

  // ==================== CATEGORIES ====================

  listCategories(includeArchived = false): CategoryWithStats[] {
    const where = includeArchived ? '' : 'WHERE c.archived = 0';
    const rows = this.queryAll(`
      SELECT
        c.*,
        (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS transaction_count,
        COALESCE((SELECT SUM(t.amount_cents) FROM transactions t WHERE t.category_id = c.id), 0) AS total_spent_cents
      FROM categories c
      ${where}
      ORDER BY c.archived ASC, c.kind ASC, c.name ASC
    `);
    return rows.map((r) => this.mapCategory(r));
  }

  getCategoryById(id: number): CategoryWithStats | null {
    const row = this.queryOne(
      `
      SELECT
        c.*,
        (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS transaction_count,
        COALESCE((SELECT SUM(t.amount_cents) FROM transactions t WHERE t.category_id = c.id), 0) AS total_spent_cents
      FROM categories c
      WHERE c.id = ?
      `,
      [id],
    );
    return row ? this.mapCategory(row) : null;
  }

  createCategory(input: CreateCategoryInput): CategoryWithStats {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Category name is required.');
    }
    const now = new Date().toISOString();
    const id = this.runAndPersist(
      `INSERT INTO categories (name, kind, color, icon, archived, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [name, input.kind, input.color || '#0f766e', input.icon || 'tag', now],
    );
    const created = this.getCategoryById(id);
    if (!created) throw new Error('Failed to load created category.');
    return created;
  }

  updateCategory(input: UpdateCategoryInput): CategoryWithStats {
    const existing = this.getCategoryById(input.id);
    if (!existing) {
      throw new Error(`Category #${input.id} not found.`);
    }
    const name = input.name !== undefined ? input.name.trim() : existing.name;
    if (!name) {
      throw new Error('Category name cannot be empty.');
    }
    this.runAndPersist(
      `UPDATE categories SET name = ?, kind = ?, color = ?, icon = ?, archived = ? WHERE id = ?`,
      [
        name,
        input.kind ?? existing.kind,
        input.color ?? existing.color,
        input.icon ?? existing.icon,
        input.archived !== undefined ? (input.archived ? 1 : 0) : existing.archived ? 1 : 0,
        input.id,
      ],
    );
    const updated = this.getCategoryById(input.id);
    if (!updated) throw new Error('Failed to load updated category.');
    return updated;
  }

  deleteCategory(id: number): void {
    this.runAndPersist('DELETE FROM categories WHERE id = ?', [id]);
  }

  // ==================== TRANSACTIONS ====================

  listTransactions(filter: TransactionFilter = {}): TransactionWithRelations[] {
    const conditions: string[] = [];
    const params: BindParams = [];

    if (filter.search && filter.search.trim()) {
      const q = `%${filter.search.trim().toLowerCase()}%`;
      conditions.push(
        '(LOWER(t.payee) LIKE ? OR LOWER(t.notes) LIKE ? OR LOWER(COALESCE(c.name, \'\')) LIKE ? OR LOWER(a.name) LIKE ?)',
      );
      params.push(q, q, q, q);
    }

    if (filter.accountId != null) {
      conditions.push('(t.account_id = ? OR t.transfer_account_id = ?)');
      params.push(filter.accountId, filter.accountId);
    }

    if (filter.categoryId != null) {
      conditions.push('t.category_id = ?');
      params.push(filter.categoryId);
    }

    if (filter.type && filter.type !== 'all') {
      conditions.push('t.type = ?');
      params.push(filter.type);
    }

    if (filter.status && filter.status !== 'all') {
      conditions.push('t.status = ?');
      params.push(filter.status);
    }

    if (filter.startDate) {
      conditions.push('t.date >= ?');
      params.push(filter.startDate);
    }

    if (filter.endDate) {
      conditions.push('t.date <= ?');
      params.push(filter.endDate);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sortDir = filter.sortDir === 'asc' ? 'ASC' : 'DESC';
    let orderClause = `t.date ${sortDir}, t.id ${sortDir}`;
    if (filter.sortBy === 'amount') {
      orderClause = `t.amount_cents ${sortDir}, t.date DESC, t.id DESC`;
    } else if (filter.sortBy === 'payee') {
      orderClause = `LOWER(t.payee) ${sortDir}, t.date DESC, t.id DESC`;
    }

    let limitClause = '';
    if (filter.limit != null && filter.limit > 0) {
      limitClause = ` LIMIT ${Math.floor(filter.limit)}`;
      if (filter.offset != null && filter.offset > 0) {
        limitClause += ` OFFSET ${Math.floor(filter.offset)}`;
      }
    }

    const rows = this.queryAll(
      `
      SELECT
        t.*,
        a.name AS account_name,
        c.name AS category_name,
        c.color AS category_color,
        ta.name AS transfer_account_name
      FROM transactions t
      INNER JOIN accounts a ON a.id = t.account_id
      LEFT JOIN categories c ON c.id = t.category_id
      LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
      ${whereClause}
      ORDER BY ${orderClause}
      ${limitClause}
      `,
      params,
    );

    return rows.map((r) => this.mapTransaction(r));
  }

  getTransactionById(id: number): TransactionWithRelations | null {
    const row = this.queryOne(
      `
      SELECT
        t.*,
        a.name AS account_name,
        c.name AS category_name,
        c.color AS category_color,
        ta.name AS transfer_account_name
      FROM transactions t
      INNER JOIN accounts a ON a.id = t.account_id
      LEFT JOIN categories c ON c.id = t.category_id
      LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
      WHERE t.id = ?
      `,
      [id],
    );
    return row ? this.mapTransaction(row) : null;
  }

  createTransaction(input: CreateTransactionInput): TransactionWithRelations {
    const payee = input.payee.trim();
    if (!payee) throw new Error('Payee is required.');
    const amountCents = Math.round(input.amountCents);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      throw new Error('Transaction amount must be greater than zero.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
      throw new Error('Transaction date must be in YYYY-MM-DD format.');
    }
    if (input.type === 'transfer' && input.transferAccountId === input.accountId) {
      throw new Error('Transfer source and destination accounts must differ.');
    }

    const now = new Date().toISOString();
    const id = this.runAndPersist(
      `INSERT INTO transactions
        (account_id, category_id, type, amount_cents, date, payee, notes, status, transfer_account_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.accountId,
        input.type === 'transfer' ? null : (input.categoryId ?? null),
        input.type,
        amountCents,
        input.date,
        payee,
        (input.notes ?? '').trim(),
        input.status ?? 'cleared',
        input.type === 'transfer' ? (input.transferAccountId ?? null) : null,
        now,
        now,
      ],
    );

    const created = this.getTransactionById(id);
    if (!created) throw new Error('Failed to load created transaction.');
    return created;
  }

  updateTransaction(input: UpdateTransactionInput): TransactionWithRelations {
    const existing = this.getTransactionById(input.id);
    if (!existing) throw new Error(`Transaction #${input.id} not found.`);

    const nextType = input.type ?? existing.type;
    const nextAccountId = input.accountId ?? existing.accountId;
    const nextTransferAccountId =
      nextType === 'transfer'
        ? input.transferAccountId !== undefined
          ? input.transferAccountId
          : existing.transferAccountId
        : null;

    if (nextType === 'transfer' && nextTransferAccountId === nextAccountId) {
      throw new Error('Transfer source and destination accounts must differ.');
    }

    const payee = input.payee !== undefined ? input.payee.trim() : existing.payee;
    if (!payee) throw new Error('Payee cannot be empty.');

    const amountCents =
      input.amountCents !== undefined ? Math.round(input.amountCents) : existing.amountCents;
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      throw new Error('Transaction amount must be greater than zero.');
    }

    const date = input.date ?? existing.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Transaction date must be in YYYY-MM-DD format.');
    }

    const categoryId =
      nextType === 'transfer'
        ? null
        : input.categoryId !== undefined
          ? input.categoryId
          : existing.categoryId;

    const now = new Date().toISOString();
    this.runAndPersist(
      `UPDATE transactions
       SET account_id = ?, category_id = ?, type = ?, amount_cents = ?, date = ?, payee = ?, notes = ?, status = ?, transfer_account_id = ?, updated_at = ?
       WHERE id = ?`,
      [
        nextAccountId,
        categoryId,
        nextType,
        amountCents,
        date,
        payee,
        input.notes !== undefined ? input.notes.trim() : existing.notes,
        input.status ?? existing.status,
        nextTransferAccountId,
        now,
        input.id,
      ],
    );

    const updated = this.getTransactionById(input.id);
    if (!updated) throw new Error('Failed to load updated transaction.');
    return updated;
  }

  deleteTransaction(id: number): void {
    this.runAndPersist('DELETE FROM transactions WHERE id = ?', [id]);
  }

  // ==================== BUDGETS ====================

  listBudgets(month: string): BudgetWithActual[] {
    const { start, end } = getMonthBounds(month);
    const rows = this.queryAll(
      `
      SELECT
        b.*,
        c.name AS category_name,
        c.color AS category_color,
        COALESCE((
          SELECT SUM(t.amount_cents)
          FROM transactions t
          WHERE t.category_id = b.category_id
            AND t.type = 'expense'
            AND t.date >= ?
            AND t.date <= ?
        ), 0) AS spent_cents
      FROM budgets b
      INNER JOIN categories c ON c.id = b.category_id
      WHERE b.month = ?
      ORDER BY c.name ASC
      `,
      [start, end, month],
    );

    return rows.map((r) => this.mapBudget(r));
  }

  upsertBudget(input: UpsertBudgetInput): BudgetWithActual {
    if (!/^\d{4}-\d{2}$/.test(input.month)) {
      throw new Error('Budget month must be in YYYY-MM format.');
    }
    const limitCents = Math.round(input.limitCents);
    if (!Number.isFinite(limitCents) || limitCents < 0) {
      throw new Error('Budget limit must be zero or positive.');
    }
    const now = new Date().toISOString();
    this.runAndPersist(
      `INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(category_id, month) DO UPDATE SET
         limit_cents = excluded.limit_cents,
         updated_at = excluded.updated_at`,
      [input.categoryId, input.month, limitCents, now, now],
    );

    const all = this.listBudgets(input.month);
    const found = all.find((b) => b.categoryId === input.categoryId);
    if (!found) throw new Error('Failed to load upserted budget.');
    return found;
  }

  deleteBudget(id: number): void {
    this.runAndPersist('DELETE FROM budgets WHERE id = ?', [id]);
  }

  copyPreviousBudgets(targetMonth: string): number {
    const prevMonth = shiftMonth(targetMonth, -1);
    const prevRows = this.queryAll(
      'SELECT category_id, limit_cents FROM budgets WHERE month = ?',
      [prevMonth],
    );
    if (prevRows.length === 0) return 0;

    const now = new Date().toISOString();
    let copied = 0;
    this.conn.instance.run('BEGIN TRANSACTION;');
    try {
      const stmt = this.conn.instance.prepare(
        `INSERT OR IGNORE INTO budgets (category_id, month, limit_cents, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      );
      try {
        for (const r of prevRows) {
          stmt.run([Number(r.category_id), targetMonth, Number(r.limit_cents), now, now]);
          if (this.conn.instance.getRowsModified() > 0) {
            copied += 1;
          }
        }
      } finally {
        stmt.free();
      }
      this.conn.instance.run('COMMIT;');
      this.conn.persist();
    } catch (err) {
      this.conn.instance.run('ROLLBACK;');
      throw err;
    }
    return copied;
  }

  // ==================== SETTINGS ====================

  getSettings(): AppSettings {
    const rows = this.queryAll('SELECT key, value FROM settings');
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(String(r.key), String(r.value));
    }
    const rawDefaultAcc = map.get('defaultAccountId');
    const parsedDefaultAcc = rawDefaultAcc ? Number(rawDefaultAcc) : null;
    const rawTheme = map.get('theme');
    const theme: ThemePreference =
      rawTheme === 'light' || rawTheme === 'dark' || rawTheme === 'system'
        ? rawTheme
        : 'system';
    const rawDateFormat = map.get('dateFormat');
    const dateFormat: AppSettings['dateFormat'] =
      rawDateFormat === 'MM/DD/YYYY' || rawDateFormat === 'DD/MM/YYYY'
        ? rawDateFormat
        : 'YYYY-MM-DD';

    return {
      currency: map.get('currency') || 'USD',
      theme,
      defaultAccountId:
        parsedDefaultAcc && Number.isFinite(parsedDefaultAcc) ? parsedDefaultAcc : null,
      dateFormat,
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const previousCurrency = this.getSettings().currency;
    const nextCurrency =
      partial.currency !== undefined
        ? partial.currency.trim().toUpperCase() || 'USD'
        : undefined;

    const entries: Array<[string, string]> = [];
    if (nextCurrency !== undefined) {
      entries.push(['currency', nextCurrency]);
    }
    if (partial.theme !== undefined) {
      entries.push(['theme', partial.theme]);
    }
    if (partial.defaultAccountId !== undefined) {
      entries.push([
        'defaultAccountId',
        partial.defaultAccountId == null ? '' : String(partial.defaultAccountId),
      ]);
    }
    if (partial.dateFormat !== undefined) {
      entries.push(['dateFormat', partial.dateFormat]);
    }

    if (entries.length > 0) {
      this.conn.instance.run('BEGIN TRANSACTION;');
      try {
        const stmt = this.conn.instance.prepare(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        );
        try {
          for (const [k, v] of entries) {
            stmt.run([k, v]);
          }
        } finally {
          stmt.free();
        }
        if (nextCurrency && nextCurrency !== previousCurrency) {
          this.conn.instance.run(
            'UPDATE accounts SET currency = ?, updated_at = ? WHERE currency = ?',
            [nextCurrency, new Date().toISOString(), previousCurrency],
          );
        }
        this.conn.instance.run('COMMIT;');
        this.conn.persist();
      } catch (err) {
        this.conn.instance.run('ROLLBACK;');
        throw err;
      }
    }
    return this.getSettings();
  }

  // ==================== ANALYTICS / OVERVIEW ====================

  getOverview(month: string): OverviewData {
    const accounts = this.listAccounts(false);
    const netWorthCents = accounts.reduce((sum, acc) => sum + acc.balanceCents, 0);

    const currentBounds = getMonthBounds(month);
    const prevMonth = shiftMonth(month, -1);
    const prevBounds = getMonthBounds(prevMonth);

    const currentTotals = this.getMonthTotals(currentBounds.start, currentBounds.end);
    const prevTotals = this.getMonthTotals(prevBounds.start, prevBounds.end);

    const monthlyNetCents = currentTotals.incomeCents - currentTotals.expenseCents;
    const savingsRatePct =
      currentTotals.incomeCents > 0
        ? Math.round((monthlyNetCents / currentTotals.incomeCents) * 1000) / 10
        : 0;

    const incomeDeltaPct =
      prevTotals.incomeCents > 0
        ? Math.round(
            ((currentTotals.incomeCents - prevTotals.incomeCents) / prevTotals.incomeCents) *
              1000,
          ) / 10
        : null;

    const expenseDeltaPct =
      prevTotals.expenseCents > 0
        ? Math.round(
            ((currentTotals.expenseCents - prevTotals.expenseCents) / prevTotals.expenseCents) *
              1000,
          ) / 10
        : null;

    // 6-month Cash Flow ending in `month`
    const months: string[] = [];
    for (let offset = -5; offset <= 0; offset += 1) {
      months.push(shiftMonth(month, offset));
    }
    const rangeStart = getMonthBounds(months[0]).start;
    const rangeEnd = currentBounds.end;

    const monthlyRows = this.queryAll(
      `
      SELECT
        substr(date, 1, 7) AS ym,
        SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END) AS income_cents,
        SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END) AS expense_cents
      FROM transactions
      WHERE date >= ? AND date <= ?
      GROUP BY ym
      `,
      [rangeStart, rangeEnd],
    );
    const monthMap = new Map<string, { income: number; expense: number }>();
    for (const r of monthlyRows) {
      monthMap.set(String(r.ym), {
        income: Number(r.income_cents ?? 0),
        expense: Number(r.expense_cents ?? 0),
      });
    }

    const cashFlow: CashFlowPoint[] = months.map((m) => {
      const entry = monthMap.get(m) ?? { income: 0, expense: 0 };
      return {
        month: m,
        label: getMonthLabel(m),
        incomeCents: entry.income,
        expenseCents: entry.expense,
        netCents: entry.income - entry.expense,
      };
    });

    // Category Breakdown for expense transactions in `month`
    const catRows = this.queryAll(
      `
      SELECT
        t.category_id,
        COALESCE(c.name, 'Uncategorized') AS category_name,
        COALESCE(c.color, '#64748b') AS color,
        SUM(t.amount_cents) AS total_cents,
        COUNT(*) AS tx_count
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
      GROUP BY t.category_id
      ORDER BY total_cents DESC
      `,
      [currentBounds.start, currentBounds.end],
    );

    const totalExpense = currentTotals.expenseCents;
    const categoryBreakdown: CategorySpendItem[] = catRows.map((r) => {
      const amount = Number(r.total_cents ?? 0);
      return {
        categoryId: r.category_id == null ? null : Number(r.category_id),
        categoryName: String(r.category_name),
        color: String(r.color),
        totalCents: amount,
        sharePct: totalExpense > 0 ? Math.round((amount / totalExpense) * 1000) / 10 : 0,
        transactionCount: Number(r.tx_count ?? 0),
      };
    });

    // Budget Pulse sorted by highest utilization
    const budgetPulse = this.listBudgets(month).sort(
      (a, b) => b.percentUsed - a.percentUsed,
    );

    const recentTransactions = this.listTransactions({
      startDate: currentBounds.start,
      endDate: currentBounds.end,
      limit: 8,
    });

    const totalTxRow = this.queryOne('SELECT COUNT(*) AS cnt FROM transactions');
    const hasAnyTransactions = Number(totalTxRow?.cnt ?? 0) > 0;

    return {
      month,
      kpis: {
        netWorthCents,
        monthlyIncomeCents: currentTotals.incomeCents,
        monthlyExpenseCents: currentTotals.expenseCents,
        monthlyNetCents,
        savingsRatePct,
        incomeDeltaPct,
        expenseDeltaPct,
        transactionCount: currentTotals.count,
      },
      cashFlow,
      categoryBreakdown,
      budgetPulse,
      recentTransactions,
      hasAnyTransactions,
    };
  }

  private getMonthTotals(
    start: string,
    end: string,
  ): { incomeCents: number; expenseCents: number; count: number } {
    const row = this.queryOne(
      `
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS income_cents,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expense_cents,
        COUNT(*) AS tx_count
      FROM transactions
      WHERE date >= ? AND date <= ?
      `,
      [start, end],
    );
    return {
      incomeCents: Number(row?.income_cents ?? 0),
      expenseCents: Number(row?.expense_cents ?? 0),
      count: Number(row?.tx_count ?? 0),
    };
  }

  // ==================== CSV IMPORT / EXPORT ====================

  exportCsv(filter: TransactionFilter = {}): { csv: string; count: number } {
    const transactions = this.listTransactions(filter);
    return {
      csv: serializeTransactionsToCsv(transactions),
      count: transactions.length,
    };
  }

  importCsv(content: string, fallbackAccountId?: number): CsvImportResult {
    const { rows, errors } = parseTransactionsCsv(content);
    if (rows.length === 0) {
      return { imported: 0, skipped: 0, errors };
    }

    const accounts = this.listAccounts(true);
    if (accounts.length === 0) {
      throw new Error('Create at least one account before importing CSV transactions.');
    }

    const settings = this.getSettings();
    const defaultAccount =
      accounts.find((a) => a.id === fallbackAccountId) ??
      accounts.find((a) => a.id === settings.defaultAccountId) ??
      accounts[0];

    const accountByName = new Map(
      accounts.map((a) => [a.name.trim().toLowerCase(), a.id]),
    );

    const categories = this.listCategories(true);
    const categoryByKey = new Map(
      categories.map((c) => [`${c.kind}:${c.name.trim().toLowerCase()}`, c.id]),
    );
    const categoryByName = new Map(
      categories.map((c) => [c.name.trim().toLowerCase(), c.id]),
    );

    const now = new Date().toISOString();
    let imported = 0;
    let skipped = 0;

    this.conn.instance.run('BEGIN TRANSACTION;');
    try {
      for (const row of rows) {
        const accountId =
          (row.accountName
            ? accountByName.get(row.accountName.trim().toLowerCase())
            : undefined) ?? defaultAccount.id;

        let categoryId: number | null = null;
        if (row.type !== 'transfer' && row.categoryName) {
          const lower = row.categoryName.trim().toLowerCase();
          const kindKey = `${row.type}:${lower}`;
          categoryId =
            categoryByKey.get(kindKey) ?? categoryByName.get(lower) ?? null;

          if (categoryId === null) {
            this.conn.instance.run(
              `INSERT INTO categories (name, kind, color, icon, archived, created_at)
               VALUES (?, ?, ?, 'tag', 0, ?)`,
              [
                row.categoryName.trim(),
                row.type,
                row.type === 'income' ? '#059669' : '#0f766e',
                now,
              ],
            );
            const idRow = this.queryOne('SELECT last_insert_rowid() AS id');
            categoryId = Number(idRow?.id ?? 0);
            categoryByKey.set(kindKey, categoryId);
            categoryByName.set(lower, categoryId);
          }
        }

        // Duplicate check (same date, payee, amount, type, account)
        const dup = this.queryOne(
          `SELECT id FROM transactions
           WHERE date = ? AND payee = ? AND amount_cents = ? AND type = ? AND account_id = ?
           LIMIT 1`,
          [row.date, row.payee, row.amountCents, row.type, accountId],
        );
        if (dup) {
          skipped += 1;
          continue;
        }

        this.conn.instance.run(
          `INSERT INTO transactions
            (account_id, category_id, type, amount_cents, date, payee, notes, status, transfer_account_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
          [
            accountId,
            categoryId,
            row.type,
            row.amountCents,
            row.date,
            row.payee,
            row.notes,
            row.status,
            now,
            now,
          ],
        );
        imported += 1;
      }
      this.conn.instance.run('COMMIT;');
      this.conn.persist();
    } catch (err) {
      this.conn.instance.run('ROLLBACK;');
      throw err;
    }

    return { imported, skipped, errors };
  }

  // ==================== DB INFO & SAMPLE DATA ====================

  getDatabaseInfo(): DatabaseInfo {
    const txCnt = Number(
      this.queryOne('SELECT COUNT(*) AS cnt FROM transactions')?.cnt ?? 0,
    );
    const accCnt = Number(
      this.queryOne('SELECT COUNT(*) AS cnt FROM accounts WHERE archived = 0')?.cnt ?? 0,
    );
    const catCnt = Number(
      this.queryOne('SELECT COUNT(*) AS cnt FROM categories WHERE archived = 0')?.cnt ?? 0,
    );
    return {
      dbPath: this.conn.dbPath,
      sizeBytes: this.conn.getSizeBytes(),
      schemaVersion: getSchemaVersion(this.conn.instance),
      transactionCount: txCnt,
      accountCount: accCnt,
      categoryCount: catCnt,
    };
  }

  seedSampleData(anchorMonth?: string): {
    transactionsCreated: number;
    budgetsCreated: number;
  } {
    const now = new Date();
    const currentMonth =
      anchorMonth ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const accounts = this.listAccounts(false);
    const categories = this.listCategories(false);

    const checking =
      accounts.find((a) => a.type === 'checking') ?? accounts[0];
    const savings =
      accounts.find((a) => a.type === 'savings') ?? checking;
    const credit =
      accounts.find((a) => a.type === 'credit') ?? checking;

    if (!checking) {
      throw new Error('No active account available to seed sample data.');
    }

    // Set realistic opening balances if currently 0
    if (checking.openingBalanceCents === 0 && checking.transactionCount === 0) {
      this.updateAccount({ id: checking.id, openingBalanceCents: 642000 });
    }
    if (
      savings.id !== checking.id &&
      savings.openingBalanceCents === 0 &&
      savings.transactionCount === 0
    ) {
      this.updateAccount({ id: savings.id, openingBalanceCents: 1850000 });
    }

    const catId = (name: string): number | null =>
      categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ?? null;

    const budgetTemplate: Array<[string, number]> = [
      ['Housing', 185000],
      ['Groceries', 65000],
      ['Dining', 35000],
      ['Transportation', 24000],
      ['Utilities', 22000],
      ['Subscriptions', 12000],
      ['Entertainment', 20000],
      ['Shopping', 30000],
      ['Healthcare', 18000],
    ];

    let transactionsCreated = 0;
    let budgetsCreated = 0;
    const timestamp = new Date().toISOString();

    this.conn.instance.run('BEGIN TRANSACTION;');
    try {
      for (let offset = -5; offset <= 0; offset += 1) {
        const ym = shiftMonth(currentMonth, offset);
        const variance = (offset + 6) % 3;

        const monthlyTx: Array<{
          day: string;
          accountId: number;
          categoryId: number | null;
          type: TransactionType;
          amountCents: number;
          payee: string;
          notes: string;
          status?: TransactionStatus;
          transferAccountId?: number | null;
        }> = [
          {
            day: '01',
            accountId: checking.id,
            categoryId: catId('Salary'),
            type: 'income',
            amountCents: 315000,
            payee: 'Northstar Labs Payroll',
            notes: 'Bi-weekly salary deposit',
          },
          {
            day: '02',
            accountId: checking.id,
            categoryId: catId('Housing'),
            type: 'expense',
            amountCents: 185000,
            payee: 'Harborview Apartments',
            notes: 'Monthly rent',
          },
          {
            day: '04',
            accountId: credit.id,
            categoryId: catId('Groceries'),
            type: 'expense',
            amountCents: 14850 + variance * 1400,
            payee: 'Trader Joe\'s',
            notes: 'Weekly groceries',
          },
          {
            day: '06',
            accountId: checking.id,
            categoryId: catId('Utilities'),
            type: 'expense',
            amountCents: 13200 + variance * 950,
            payee: 'Pacific Gas & Electric',
            notes: 'Electricity & gas bill',
          },
          {
            day: '07',
            accountId: credit.id,
            categoryId: catId('Subscriptions'),
            type: 'expense',
            amountCents: 6500,
            payee: 'FiberNet Internet',
            notes: 'Home gigabit internet',
          },
          {
            day: '09',
            accountId: credit.id,
            categoryId: catId('Dining'),
            type: 'expense',
            amountCents: 6420 + variance * 1150,
            payee: 'Koma Ramen & Izakaya',
            notes: 'Dinner with friends',
          },
          {
            day: '11',
            accountId: credit.id,
            categoryId: catId('Transportation'),
            type: 'expense',
            amountCents: 5840 + variance * 600,
            payee: 'Metro Transit & Fuel',
            notes: 'Commute pass and gas',
          },
          {
            day: '13',
            accountId: credit.id,
            categoryId: catId('Groceries'),
            type: 'expense',
            amountCents: 16230 + variance * 900,
            payee: 'Whole Foods Market',
            notes: 'Fresh produce & pantry',
          },
          {
            day: '15',
            accountId: checking.id,
            categoryId: catId('Salary'),
            type: 'income',
            amountCents: 315000,
            payee: 'Northstar Labs Payroll',
            notes: 'Bi-weekly salary deposit',
          },
          {
            day: '16',
            accountId: credit.id,
            categoryId: catId('Subscriptions'),
            type: 'expense',
            amountCents: 3299,
            payee: 'Cloud Drive & Music',
            notes: 'Monthly digital bundle',
          },
          {
            day: '18',
            accountId: credit.id,
            categoryId: catId('Healthcare'),
            type: 'expense',
            amountCents: 4500 + (offset % 2 === 0 ? 6500 : 0),
            payee: 'City Wellness Pharmacy',
            notes: 'Prescriptions & wellness',
          },
          {
            day: '20',
            accountId: checking.id,
            categoryId: catId('Freelance'),
            type: 'income',
            amountCents: offset % 2 === 0 ? 78000 : 42000,
            payee: 'Design Advisory Retainer',
            notes: 'Consulting invoice',
          },
          {
            day: '21',
            accountId: credit.id,
            categoryId: catId('Groceries'),
            type: 'expense',
            amountCents: 15400 + variance * 1200,
            payee: 'Trader Joe\'s',
            notes: 'Weekly groceries',
          },
          {
            day: '22',
            accountId: credit.id,
            categoryId: catId('Dining'),
            type: 'expense',
            amountCents: 8950 + variance * 1800,
            payee: 'Bistro Verde',
            notes: 'Weekend brunch & coffee',
          },
          {
            day: '24',
            accountId: credit.id,
            categoryId: catId('Entertainment'),
            type: 'expense',
            amountCents: 7400 + variance * 2100,
            payee: 'Alamo Cinema & Concert',
            notes: 'Evening tickets',
          },
          {
            day: '25',
            accountId: credit.id,
            categoryId: catId('Shopping'),
            type: 'expense',
            amountCents: 11200 + variance * 3900,
            payee: 'REI & Home Goods',
            notes: 'Household essentials',
          },
          {
            day: '26',
            accountId: credit.id,
            categoryId: catId('Transportation'),
            type: 'expense',
            amountCents: 6250 + variance * 850,
            payee: 'Shell Service Station',
            notes: 'Fuel refill',
          },
          {
            day: '27',
            accountId: credit.id,
            categoryId: catId('Groceries'),
            type: 'expense',
            amountCents: 13890,
            payee: 'Local Farmers Market',
            notes: 'Produce & bakery',
            status: offset === 0 ? 'pending' : 'cleared',
          },
        ];

        if (savings.id !== checking.id) {
          monthlyTx.push({
            day: '28',
            accountId: checking.id,
            categoryId: null,
            type: 'transfer',
            amountCents: 60000,
            payee: 'Monthly Savings Transfer',
            notes: 'Automated reserve contribution',
            transferAccountId: savings.id,
          });
        }

        for (const tx of monthlyTx) {
          const txDate = `${ym}-${tx.day}`;
          const dup = this.queryOne(
            'SELECT id FROM transactions WHERE date = ? AND payee = ? AND amount_cents = ? LIMIT 1',
            [txDate, tx.payee, tx.amountCents],
          );
          if (dup) continue;

          this.conn.instance.run(
            `INSERT INTO transactions
              (account_id, category_id, type, amount_cents, date, payee, notes, status, transfer_account_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              tx.accountId,
              tx.categoryId,
              tx.type,
              tx.amountCents,
              txDate,
              tx.payee,
              tx.notes,
              tx.status ?? 'cleared',
              tx.transferAccountId ?? null,
              timestamp,
              timestamp,
            ],
          );
          transactionsCreated += 1;
        }

        for (const [catName, limitCents] of budgetTemplate) {
          const cid = catId(catName);
          if (!cid) continue;
          this.conn.instance.run(
            `INSERT OR IGNORE INTO budgets (category_id, month, limit_cents, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?)`,
            [cid, ym, limitCents, timestamp, timestamp],
          );
          if (this.conn.instance.getRowsModified() > 0) {
            budgetsCreated += 1;
          }
        }
      }

      this.conn.instance.run('COMMIT;');
      this.conn.persist();
    } catch (err) {
      this.conn.instance.run('ROLLBACK;');
      throw err;
    }

    return { transactionsCreated, budgetsCreated };
  }

  // ==================== MAPPERS ====================

  private mapAccount(r: SqlRow): AccountWithBalance {
    return {
      id: Number(r.id),
      name: String(r.name),
      type: String(r.type) as AccountType,
      institution: String(r.institution ?? ''),
      currency: String(r.currency ?? 'USD'),
      openingBalanceCents: Number(r.opening_balance_cents ?? 0),
      archived: Number(r.archived) === 1,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      balanceCents: Number(r.balance_cents ?? 0),
      transactionCount: Number(r.transaction_count ?? 0),
    };
  }

  private mapCategory(r: SqlRow): CategoryWithStats {
    return {
      id: Number(r.id),
      name: String(r.name),
      kind: String(r.kind) as CategoryKind,
      color: String(r.color ?? '#0f766e'),
      icon: String(r.icon ?? 'tag'),
      archived: Number(r.archived) === 1,
      createdAt: String(r.created_at),
      transactionCount: Number(r.transaction_count ?? 0),
      totalSpentCents: Number(r.total_spent_cents ?? 0),
    };
  }

  private mapTransaction(r: SqlRow): TransactionWithRelations {
    return {
      id: Number(r.id),
      accountId: Number(r.account_id),
      categoryId: r.category_id == null ? null : Number(r.category_id),
      type: String(r.type) as TransactionType,
      amountCents: Number(r.amount_cents),
      date: String(r.date),
      payee: String(r.payee),
      notes: String(r.notes ?? ''),
      status: String(r.status) as TransactionStatus,
      transferAccountId:
        r.transfer_account_id == null ? null : Number(r.transfer_account_id),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      accountName: String(r.account_name),
      categoryName: r.category_name == null ? null : String(r.category_name),
      categoryColor: r.category_color == null ? null : String(r.category_color),
      transferAccountName:
        r.transfer_account_name == null ? null : String(r.transfer_account_name),
    };
  }

  private mapBudget(r: SqlRow): BudgetWithActual {
    const limitCents = Number(r.limit_cents ?? 0);
    const spentCents = Number(r.spent_cents ?? 0);
    const remainingCents = limitCents - spentCents;
    const percentUsed =
      limitCents > 0 ? Math.round((spentCents / limitCents) * 1000) / 10 : spentCents > 0 ? 100 : 0;

    return {
      id: Number(r.id),
      categoryId: Number(r.category_id),
      month: String(r.month),
      limitCents,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      categoryName: String(r.category_name),
      categoryColor: String(r.category_color ?? '#0f766e'),
      spentCents,
      remainingCents,
      percentUsed,
    };
  }
}
