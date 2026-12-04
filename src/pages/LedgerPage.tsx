import { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  Upload,
  Pencil,
  Trash2,
  ArrowUpDown,
  RotateCcw,
} from 'lucide-react';
import type {
  AccountWithBalance,
  AppSettings,
  CategoryWithStats,
  TransactionFilter,
  TransactionStatus,
  TransactionType,
  TransactionWithRelations,
} from '../types/domain';
import { formatCurrency, formatDate } from '../lib/format';
import { ConfirmModal } from '../components/ConfirmModal';

interface LedgerPageProps {
  transactions: TransactionWithRelations[];
  accounts: AccountWithBalance[];
  categories: CategoryWithStats[];
  settings: AppSettings;
  filter: TransactionFilter;
  onFilterChange: (next: TransactionFilter) => void;
  onAddTransaction: () => void;
  onEditTransaction: (tx: TransactionWithRelations) => void;
  onDeleteTransaction: (id: number) => Promise<void>;
  onToggleStatus: (tx: TransactionWithRelations) => Promise<void>;
  onExportCsv: () => Promise<void>;
  onImportCsv: () => Promise<void>;
}

export function LedgerPage({
  transactions,
  accounts,
  categories,
  settings,
  filter,
  onFilterChange,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onToggleStatus,
  onExportCsv,
  onImportCsv,
}: LedgerPageProps) {
  const [deletingTx, setDeletingTx] = useState<TransactionWithRelations | null>(null);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const tx of transactions) {
      if (tx.type === 'income') inflow += tx.amountCents;
      else if (tx.type === 'expense') outflow += tx.amountCents;
    }
    return { count: transactions.length, inflow, outflow, net: inflow - outflow };
  }, [transactions]);

  const hasFilters = Boolean(
    filter.search ||
      filter.accountId ||
      filter.categoryId ||
      (filter.type && filter.type !== 'all') ||
      (filter.status && filter.status !== 'all') ||
      filter.startDate ||
      filter.endDate,
  );

  function toggleSort(column: 'date' | 'amount' | 'payee') {
    const currentCol = filter.sortBy ?? 'date';
    const currentDir = filter.sortDir ?? 'desc';
    const nextDir = currentCol === column && currentDir === 'desc' ? 'asc' : 'desc';
    onFilterChange({ ...filter, sortBy: column, sortDir: nextDir });
  }

  return (
    <div className="page-scroll">
      <header className="page-header">
        <div>
          <h1 className="page-title">Ledger</h1>
          <p className="page-subtitle">
            Search, filter, reconcile, and import or export your transaction history
          </p>
        </div>
        <div className="header-actions">
          <button type="button" id="ledger-import-csv" className="btn" onClick={() => void onImportCsv()}>
            <Upload size={15} />
            <span>Import CSV</span>
          </button>
          <button type="button" id="ledger-export-csv" className="btn" onClick={() => void onExportCsv()}>
            <Download size={15} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={onAddTransaction}>
            <Plus size={15} />
            <span>Add Transaction</span>
          </button>
        </div>
      </header>

      <div className="card">
        {/* Filter Controls */}
        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={15} className="search-icon" />
            <input
              id="ledger-search"
              className="input search-input"
              type="text"
              placeholder="Search payee, notes, category, account..."
              value={filter.search ?? ''}
              onChange={(e) =>
                onFilterChange({ ...filter, search: e.target.value || undefined })
              }
            />
          </div>

          <select
            aria-label="Filter by account"
            className="select"
            value={filter.accountId ?? ''}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                accountId: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            className="select"
            value={filter.categoryId ?? ''}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                categoryId: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by type"
            className="select"
            value={filter.type ?? 'all'}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                type: e.target.value as TransactionType | 'all',
              })
            }
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
            <option value="transfer">Transfers</option>
          </select>

          <select
            aria-label="Filter by status"
            className="select"
            value={filter.status ?? 'all'}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                status: e.target.value as TransactionStatus | 'all',
              })
            }
          >
            <option value="all">All Statuses</option>
            <option value="cleared">Cleared</option>
            <option value="pending">Pending</option>
          </select>

          {hasFilters ? (
            <button
              type="button"
              className="btn"
              onClick={() => onFilterChange({ sortBy: 'date', sortDir: 'desc' })}
              title="Reset filters"
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          ) : (
            <div />
          )}
        </div>

        {/* Date Range Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 14,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
            DATE RANGE:
          </span>
          <input
            aria-label="Start date"
            className="input tabular"
            style={{ width: 155, height: 32 }}
            type="date"
            value={filter.startDate ?? ''}
            onChange={(e) =>
              onFilterChange({ ...filter, startDate: e.target.value || undefined })
            }
          />
          <span style={{ color: 'var(--text-muted)' }}>to</span>
          <input
            aria-label="End date"
            className="input tabular"
            style={{ width: 155, height: 32 }}
            type="date"
            value={filter.endDate ?? ''}
            onChange={(e) =>
              onFilterChange({ ...filter, endDate: e.target.value || undefined })
            }
          />
        </div>

        {/* Summary Strip */}
        <div className="summary-strip tabular">
          <strong>
            {summary.count} {summary.count === 1 ? 'transaction' : 'transactions'}
          </strong>
          <div className="summary-metrics">
            <span>
              Inflow:{' '}
              <strong style={{ color: 'var(--positive)' }}>
                +{formatCurrency(summary.inflow, settings.currency)}
              </strong>
            </span>
            <span>
              Outflow:{' '}
              <strong style={{ color: 'var(--negative)' }}>
                -{formatCurrency(summary.outflow, settings.currency)}
              </strong>
            </span>
            <span>
              Net:{' '}
              <strong
                style={{
                  color:
                    summary.net >= 0 ? 'var(--positive)' : 'var(--negative)',
                }}
              >
                {formatCurrency(summary.net, settings.currency, { signed: true })}
              </strong>
            </span>
          </div>
        </div>

        {/* Ledger Table */}
        {transactions.length === 0 ? (
          <div className="empty-state">
            <strong>No matching transactions</strong>
            <p>
              {hasFilters
                ? 'Try widening your search or clearing active filters.'
                : 'Add your first transaction or import a CSV statement.'}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="sortable" onClick={() => toggleSort('date')}>
                    Date <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th className="sortable" onClick={() => toggleSort('payee')}>
                    Payee <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th>Account</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th className="right sortable" onClick={() => toggleSort('amount')}>
                    Amount <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td
                      className="tabular"
                      style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}
                    >
                      {formatDate(tx.date, settings.dateFormat)}
                    </td>
                    <td>
                      <div className="tx-payee">{tx.payee}</div>
                      {tx.notes && <div className="tx-notes">{tx.notes}</div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {tx.accountName}
                      {tx.type === 'transfer' && tx.transferAccountName && (
                        <span style={{ color: 'var(--text-muted)' }}>
                          {' '}
                          → {tx.transferAccountName}
                        </span>
                      )}
                    </td>
                    <td>
                      {tx.type === 'transfer' ? (
                        <span className="pill pill-info">Transfer</span>
                      ) : (
                        <span className="cat-badge">
                          <span
                            className="swatch"
                            style={{ background: tx.categoryColor || '#64748b' }}
                          />
                          {tx.categoryName || 'Uncategorized'}
                        </span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`pill status-btn ${
                          tx.status === 'cleared' ? 'pill-positive' : 'pill-warning'
                        }`}
                        title="Click to toggle cleared/pending status"
                        onClick={() => void onToggleStatus(tx)}
                      >
                        {tx.status === 'cleared' ? 'Cleared' : 'Pending'}
                      </button>
                    </td>
                    <td
                      className={`right tabular ${
                        tx.type === 'income'
                          ? 'amount-positive'
                          : tx.type === 'transfer'
                            ? 'amount-transfer'
                            : 'amount-negative'
                      }`}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                      {formatCurrency(tx.amountCents, settings.currency)}
                    </td>
                    <td className="right" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${tx.payee}`}
                        onClick={() => onEditTransaction(tx)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={`Delete ${tx.payee}`}
                        onClick={() => setDeletingTx(tx)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deletingTx)}
        title="Delete Transaction"
        message={
          deletingTx
            ? `Delete "${deletingTx.payee}" (${formatCurrency(
                deletingTx.amountCents,
                settings.currency,
              )}) on ${deletingTx.date}? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setDeletingTx(null)}
        onConfirm={() => {
          if (deletingTx) {
            const targetId = deletingTx.id;
            setDeletingTx(null);
            void onDeleteTransaction(targetId);
          }
        }}
      />
    </div>
  );
}
