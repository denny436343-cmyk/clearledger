import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  ClearLedgerApi,
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  TransactionFilter,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateTransactionInput,
  UpsertBudgetInput,
} from '../src/types/domain';

const api: ClearLedgerApi = {
  getOverview: (month: string) => ipcRenderer.invoke('ledger:getOverview', month),
  listTransactions: (filter?: TransactionFilter) =>
    ipcRenderer.invoke('ledger:listTransactions', filter),
  createTransaction: (input: CreateTransactionInput) =>
    ipcRenderer.invoke('ledger:createTransaction', input),
  updateTransaction: (input: UpdateTransactionInput) =>
    ipcRenderer.invoke('ledger:updateTransaction', input),
  deleteTransaction: (id: number) => ipcRenderer.invoke('ledger:deleteTransaction', id),

  listAccounts: (includeArchived?: boolean) =>
    ipcRenderer.invoke('ledger:listAccounts', includeArchived),
  createAccount: (input: CreateAccountInput) =>
    ipcRenderer.invoke('ledger:createAccount', input),
  updateAccount: (input: UpdateAccountInput) =>
    ipcRenderer.invoke('ledger:updateAccount', input),
  deleteAccount: (id: number) => ipcRenderer.invoke('ledger:deleteAccount', id),

  listCategories: (includeArchived?: boolean) =>
    ipcRenderer.invoke('ledger:listCategories', includeArchived),
  createCategory: (input: CreateCategoryInput) =>
    ipcRenderer.invoke('ledger:createCategory', input),
  updateCategory: (input: UpdateCategoryInput) =>
    ipcRenderer.invoke('ledger:updateCategory', input),
  deleteCategory: (id: number) => ipcRenderer.invoke('ledger:deleteCategory', id),

  listBudgets: (month: string) => ipcRenderer.invoke('ledger:listBudgets', month),
  upsertBudget: (input: UpsertBudgetInput) =>
    ipcRenderer.invoke('ledger:upsertBudget', input),
  deleteBudget: (id: number) => ipcRenderer.invoke('ledger:deleteBudget', id),
  copyPreviousBudgets: (targetMonth: string) =>
    ipcRenderer.invoke('ledger:copyPreviousBudgets', targetMonth),

  getSettings: () => ipcRenderer.invoke('ledger:getSettings'),
  updateSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('ledger:updateSettings', partial),
  getDatabaseInfo: () => ipcRenderer.invoke('ledger:getDatabaseInfo'),

  exportCsv: (filter?: TransactionFilter) => ipcRenderer.invoke('ledger:exportCsv', filter),
  importCsv: (defaultAccountId?: number) =>
    ipcRenderer.invoke('ledger:importCsv', defaultAccountId),
  backupDatabase: () => ipcRenderer.invoke('ledger:backupDatabase'),
  restoreDatabase: () => ipcRenderer.invoke('ledger:restoreDatabase'),
  seedSampleData: () => ipcRenderer.invoke('ledger:seedSampleData'),
  resetDatabase: () => ipcRenderer.invoke('ledger:resetDatabase'),
};

contextBridge.exposeInMainWorld('clearledger', api);
