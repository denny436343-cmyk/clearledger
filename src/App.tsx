import { useCallback, useEffect, useState } from 'react';
import type {
  AccountWithBalance,
  AppSettings,
  BudgetWithActual,
  CategoryWithStats,
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  DatabaseInfo,
  OverviewData,
  TransactionFilter,
  TransactionWithRelations,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateTransactionInput,
} from './types/domain';
import { getCurrentMonth } from './lib/format';
import { Sidebar, type NavSection } from './components/Sidebar';
import { MobileBottomNav, MobileTopBar } from './components/MobileNav';
import { TransactionModal } from './components/TransactionModal';
import { OverviewPage } from './pages/OverviewPage';
import { LedgerPage } from './pages/LedgerPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { AccountsPage } from './pages/AccountsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { SettingsPage } from './pages/SettingsPage';

interface ToastMessage {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

const DEFAULT_SETTINGS: AppSettings = {
  currency: 'USD',
  theme: 'system',
  defaultAccountId: null,
  dateFormat: 'YYYY-MM-DD',
};

export function App() {
  const [section, setSection] = useState<NavSection>('overview');
  const [month, setMonth] = useState<string>(getCurrentMonth());
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [transactions, setTransactions] = useState<TransactionWithRelations[]>([]);
  const [filter, setFilter] = useState<TransactionFilter>({
    sortBy: 'date',
    sortDir: 'desc',
  });
  const [budgets, setBudgets] = useState<BudgetWithActual[]>([]);
  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryWithStats[]>([]);
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionWithRelations | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Listen for OS color scheme changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : settings.theme;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  const refreshAll = useCallback(
    async (targetMonth = month, targetFilter = filter) => {
      try {
        const [
          nextSettings,
          nextOverview,
          nextTransactions,
          nextBudgets,
          nextAccounts,
          nextCategories,
          nextDbInfo,
        ] = await Promise.all([
          window.clearledger.getSettings(),
          window.clearledger.getOverview(targetMonth),
          window.clearledger.listTransactions(targetFilter),
          window.clearledger.listBudgets(targetMonth),
          window.clearledger.listAccounts(true),
          window.clearledger.listCategories(true),
          window.clearledger.getDatabaseInfo(),
        ]);

        setSettings(nextSettings);
        setOverview(nextOverview);
        setTransactions(nextTransactions);
        setBudgets(nextBudgets);
        setAccounts(nextAccounts);
        setCategories(nextCategories);
        setDbInfo(nextDbInfo);
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Failed to load ledger data.',
          'error',
        );
      }
    },
    [month, filter, pushToast],
  );

  useEffect(() => {
    void refreshAll(month, filter);
  }, [month, filter, refreshAll]);

  async function handleToggleTheme() {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    const updated = await window.clearledger.updateSettings({ theme: nextTheme });
    setSettings(updated);
  }

  async function handleUpdateSettings(partial: Partial<AppSettings>) {
    try {
      const updated = await window.clearledger.updateSettings(partial);
      setSettings(updated);
      if (partial.currency !== undefined) {
        await refreshAll();
      }
      pushToast('Settings updated.');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Unable to update settings.',
        'error',
      );
    }
  }

  async function handleSaveTransaction(
    payload: CreateTransactionInput | UpdateTransactionInput,
    isEdit: boolean,
  ) {
    if (isEdit) {
      await window.clearledger.updateTransaction(payload as UpdateTransactionInput);
      pushToast('Transaction updated.');
    } else {
      await window.clearledger.createTransaction(payload as CreateTransactionInput);
      pushToast('Transaction added to ledger.');
    }
    await refreshAll();
  }

  async function handleDeleteTransaction(id: number) {
    try {
      await window.clearledger.deleteTransaction(id);
      pushToast('Transaction deleted.');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  }

  async function handleToggleStatus(tx: TransactionWithRelations) {
    try {
      await window.clearledger.updateTransaction({
        id: tx.id,
        status: tx.status === 'cleared' ? 'pending' : 'cleared',
      });
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  }

  async function handleUpsertBudget(categoryId: number, limitCents: number) {
    try {
      await window.clearledger.upsertBudget({ categoryId, month, limitCents });
      pushToast('Budget saved.');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save budget.', 'error');
    }
  }

  async function handleDeleteBudget(id: number) {
    try {
      await window.clearledger.deleteBudget(id);
      pushToast('Budget removed.');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to remove budget.', 'error');
    }
  }

  async function handleCopyPreviousBudgets() {
    try {
      const copied = await window.clearledger.copyPreviousBudgets(month);
      if (copied === 0) {
        pushToast('No new budgets to copy from the previous month.');
      } else {
        pushToast(`Copied ${copied} budget${copied === 1 ? '' : 's'} from last month.`);
        await refreshAll();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Copy failed.', 'error');
    }
  }

  async function handleCreateAccount(input: CreateAccountInput) {
    await window.clearledger.createAccount(input);
    pushToast(`Account "${input.name}" created.`);
    await refreshAll();
  }

  async function handleUpdateAccount(input: UpdateAccountInput) {
    await window.clearledger.updateAccount(input);
    pushToast('Account updated.');
    await refreshAll();
  }

  async function handleDeleteAccount(id: number) {
    try {
      await window.clearledger.deleteAccount(id);
      pushToast('Account deleted.');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  }

  async function handleCreateCategory(input: CreateCategoryInput) {
    await window.clearledger.createCategory(input);
    pushToast(`Category "${input.name}" created.`);
    await refreshAll();
  }

  async function handleUpdateCategory(input: UpdateCategoryInput) {
    await window.clearledger.updateCategory(input);
    pushToast('Category updated.');
    await refreshAll();
  }

  async function handleDeleteCategory(id: number) {
    try {
      await window.clearledger.deleteCategory(id);
      pushToast('Category deleted.');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  }

  async function handleExportCsv(useCurrentFilter: boolean) {
    try {
      const res = await window.clearledger.exportCsv(
        useCurrentFilter ? filter : undefined,
      );
      if (!res.canceled) {
        pushToast(`Exported ${res.count ?? 0} transactions to CSV.`);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    }
  }

  async function handleImportCsv() {
    try {
      const res = await window.clearledger.importCsv(
        settings.defaultAccountId ?? undefined,
      );
      if (res.canceled) return;
      const msg = `Imported ${res.imported ?? 0} rows${
        res.skipped ? ` (${res.skipped} duplicate skipped)` : ''
      }${res.errors?.length ? ` · ${res.errors.length} row errors` : ''}.`;
      pushToast(msg, res.errors?.length && !res.imported ? 'error' : 'info');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'CSV import failed.', 'error');
    }
  }

  async function handleBackupDatabase() {
    try {
      const res = await window.clearledger.backupDatabase();
      if (!res.canceled) {
        pushToast('SQLite database backup saved.');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Backup failed.', 'error');
    }
  }

  async function handleRestoreDatabase() {
    try {
      const res = await window.clearledger.restoreDatabase();
      if (!res.canceled) {
        pushToast('SQLite database restored and verified.');
        await refreshAll();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  }

  async function handleSeedSampleData() {
    try {
      const res = await window.clearledger.seedSampleData();
      pushToast(
        `Loaded ${res.transactionsCreated} sample transactions and ${res.budgetsCreated} budgets.`,
      );
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Seeding failed.', 'error');
    }
  }

  async function handleResetDatabase() {
    try {
      await window.clearledger.resetDatabase();
      pushToast('Database reset to clean defaults.');
      await refreshAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Reset failed.', 'error');
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeSection={section}
        onSelectSection={setSection}
        onAddTransaction={() => {
          setEditingTx(null);
          setTxModalOpen(true);
        }}
        resolvedTheme={resolvedTheme}
        onToggleTheme={() => void handleToggleTheme()}
      />

      <MobileTopBar
        onAddTransaction={() => {
          setEditingTx(null);
          setTxModalOpen(true);
        }}
        resolvedTheme={resolvedTheme}
        onToggleTheme={() => void handleToggleTheme()}
      />

      <main className="main-area">
        {section === 'overview' && (
          <OverviewPage
            overview={overview}
            month={month}
            settings={settings}
            onMonthChange={setMonth}
            onAddTransaction={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setTxModalOpen(true);
            }}
            onNavigateLedger={() => setSection('ledger')}
            onNavigateBudgets={() => setSection('budgets')}
            onSeedSampleData={handleSeedSampleData}
          />
        )}

        {section === 'ledger' && (
          <LedgerPage
            transactions={transactions}
            accounts={accounts}
            categories={categories}
            settings={settings}
            filter={filter}
            onFilterChange={setFilter}
            onAddTransaction={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setTxModalOpen(true);
            }}
            onDeleteTransaction={handleDeleteTransaction}
            onToggleStatus={handleToggleStatus}
            onExportCsv={() => handleExportCsv(true)}
            onImportCsv={handleImportCsv}
          />
        )}

        {section === 'budgets' && (
          <BudgetsPage
            month={month}
            budgets={budgets}
            categories={categories}
            settings={settings}
            onMonthChange={setMonth}
            onUpsertBudget={handleUpsertBudget}
            onDeleteBudget={handleDeleteBudget}
            onCopyPrevious={handleCopyPreviousBudgets}
          />
        )}

        {section === 'accounts' && (
          <AccountsPage
            accounts={accounts}
            settings={settings}
            onCreateAccount={handleCreateAccount}
            onUpdateAccount={handleUpdateAccount}
            onDeleteAccount={handleDeleteAccount}
          />
        )}

        {section === 'categories' && (
          <CategoriesPage
            categories={categories}
            settings={settings}
            onCreateCategory={handleCreateCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        )}

        {section === 'settings' && (
          <SettingsPage
            settings={settings}
            accounts={accounts}
            dbInfo={dbInfo}
            onUpdateSettings={handleUpdateSettings}
            onBackupDatabase={handleBackupDatabase}
            onRestoreDatabase={handleRestoreDatabase}
            onExportCsv={() => handleExportCsv(false)}
            onImportCsv={handleImportCsv}
            onSeedSampleData={handleSeedSampleData}
            onResetDatabase={handleResetDatabase}
          />
        )}
      </main>

      <MobileBottomNav activeSection={section} onSelectSection={setSection} />

      <TransactionModal
        open={txModalOpen}
        editing={editingTx}
        accounts={accounts}
        categories={categories}
        defaultAccountId={settings.defaultAccountId}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
      />

      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast${t.kind === 'error' ? ' error' : ''}`}>
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
