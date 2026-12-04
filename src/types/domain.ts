export type AccountType = 'checking' | 'savings' | 'credit' | 'cash' | 'investment';
export type CategoryKind = 'expense' | 'income' | 'transfer';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionStatus = 'cleared' | 'pending';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  institution: string;
  currency: string;
  openingBalanceCents: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountWithBalance extends Account {
  balanceCents: number;
  transactionCount: number;
}

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  institution?: string;
  currency?: string;
  openingBalanceCents?: number;
}

export interface UpdateAccountInput {
  id: number;
  name?: string;
  type?: AccountType;
  institution?: string;
  currency?: string;
  openingBalanceCents?: number;
  archived?: boolean;
}

export interface Category {
  id: number;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  archived: boolean;
  createdAt: string;
}

export interface CategoryWithStats extends Category {
  transactionCount: number;
  totalSpentCents: number;
}

export interface CreateCategoryInput {
  name: string;
  kind: CategoryKind;
  color: string;
  icon?: string;
}

export interface UpdateCategoryInput {
  id: number;
  name?: string;
  kind?: CategoryKind;
  color?: string;
  icon?: string;
  archived?: boolean;
}

export interface Transaction {
  id: number;
  accountId: number;
  categoryId: number | null;
  type: TransactionType;
  amountCents: number;
  date: string; // YYYY-MM-DD
  payee: string;
  notes: string;
  status: TransactionStatus;
  transferAccountId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionWithRelations extends Transaction {
  accountName: string;
  categoryName: string | null;
  categoryColor: string | null;
  transferAccountName: string | null;
}

export interface CreateTransactionInput {
  accountId: number;
  categoryId?: number | null;
  type: TransactionType;
  amountCents: number;
  date: string;
  payee: string;
  notes?: string;
  status?: TransactionStatus;
  transferAccountId?: number | null;
}

export interface UpdateTransactionInput {
  id: number;
  accountId?: number;
  categoryId?: number | null;
  type?: TransactionType;
  amountCents?: number;
  date?: string;
  payee?: string;
  notes?: string;
  status?: TransactionStatus;
  transferAccountId?: number | null;
}

export interface TransactionFilter {
  search?: string;
  accountId?: number | null;
  categoryId?: number | null;
  type?: TransactionType | 'all';
  status?: TransactionStatus | 'all';
  startDate?: string;
  endDate?: string;
  sortBy?: 'date' | 'amount' | 'payee';
  sortDir?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface Budget {
  id: number;
  categoryId: number;
  month: string; // YYYY-MM
  limitCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetWithActual extends Budget {
  categoryName: string;
  categoryColor: string;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
}

export interface UpsertBudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

export interface AppSettings {
  currency: string;
  theme: ThemePreference;
  defaultAccountId: number | null;
  dateFormat: 'YYYY-MM-DD' | 'MM/DD/YYYY' | 'DD/MM/YYYY';
}

export interface OverviewKpis {
  netWorthCents: number;
  monthlyIncomeCents: number;
  monthlyExpenseCents: number;
  monthlyNetCents: number;
  savingsRatePct: number;
  incomeDeltaPct: number | null;
  expenseDeltaPct: number | null;
  transactionCount: number;
}

export interface CashFlowPoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Jul"
  incomeCents: number;
  expenseCents: number;
  netCents: number;
}

export interface CategorySpendItem {
  categoryId: number | null;
  categoryName: string;
  color: string;
  totalCents: number;
  sharePct: number;
  transactionCount: number;
}

export interface OverviewData {
  month: string;
  kpis: OverviewKpis;
  cashFlow: CashFlowPoint[];
  categoryBreakdown: CategorySpendItem[];
  budgetPulse: BudgetWithActual[];
  recentTransactions: TransactionWithRelations[];
  hasAnyTransactions: boolean;
}

export interface CsvImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export interface DatabaseInfo {
  dbPath: string;
  sizeBytes: number;
  schemaVersion: number;
  transactionCount: number;
  accountCount: number;
  categoryCount: number;
}

export interface FileOperationResult {
  canceled?: boolean;
  filePath?: string;
  count?: number;
  imported?: number;
  skipped?: number;
  errors?: string[];
}

export interface ClearLedgerApi {
  getOverview: (month: string) => Promise<OverviewData>;
  listTransactions: (filter?: TransactionFilter) => Promise<TransactionWithRelations[]>;
  createTransaction: (input: CreateTransactionInput) => Promise<TransactionWithRelations>;
  updateTransaction: (input: UpdateTransactionInput) => Promise<TransactionWithRelations>;
  deleteTransaction: (id: number) => Promise<void>;
  listAccounts: (includeArchived?: boolean) => Promise<AccountWithBalance[]>;
  createAccount: (input: CreateAccountInput) => Promise<AccountWithBalance>;
  updateAccount: (input: UpdateAccountInput) => Promise<AccountWithBalance>;
  deleteAccount: (id: number) => Promise<void>;
  listCategories: (includeArchived?: boolean) => Promise<CategoryWithStats[]>;
  createCategory: (input: CreateCategoryInput) => Promise<CategoryWithStats>;
  updateCategory: (input: UpdateCategoryInput) => Promise<CategoryWithStats>;
  deleteCategory: (id: number) => Promise<void>;
  listBudgets: (month: string) => Promise<BudgetWithActual[]>;
  upsertBudget: (input: UpsertBudgetInput) => Promise<BudgetWithActual>;
  deleteBudget: (id: number) => Promise<void>;
  copyPreviousBudgets: (targetMonth: string) => Promise<number>;
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  getDatabaseInfo: () => Promise<DatabaseInfo>;
  exportCsv: (filter?: TransactionFilter) => Promise<FileOperationResult>;
  importCsv: (defaultAccountId?: number) => Promise<FileOperationResult>;
  backupDatabase: () => Promise<FileOperationResult>;
  restoreDatabase: () => Promise<FileOperationResult>;
  seedSampleData: () => Promise<{ transactionsCreated: number; budgetsCreated: number }>;
  resetDatabase: () => Promise<void>;
}
