import { ArrowDownRight, ArrowUpRight, Sparkles, Plus, ArrowRight } from 'lucide-react';
import type {
  AppSettings,
  OverviewData,
  TransactionWithRelations,
} from '../types/domain';
import { formatCurrency, formatDate } from '../lib/format';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { CashFlowChart } from '../components/CashFlowChart';
import { CategoryBreakdown } from '../components/CategoryBreakdown';
import { BudgetPulse } from '../components/BudgetPulse';

interface OverviewPageProps {
  overview: OverviewData | null;
  month: string;
  settings: AppSettings;
  onMonthChange: (month: string) => void;
  onAddTransaction: () => void;
  onEditTransaction: (tx: TransactionWithRelations) => void;
  onNavigateLedger: () => void;
  onNavigateBudgets: () => void;
  onSeedSampleData: () => Promise<void>;
}

export function OverviewPage({
  overview,
  month,
  settings,
  onMonthChange,
  onAddTransaction,
  onEditTransaction,
  onNavigateLedger,
  onNavigateBudgets,
  onSeedSampleData,
}: OverviewPageProps) {
  const { currency, dateFormat } = settings;

  if (!overview) {
    return (
      <div className="page-scroll">
        <div className="empty-state">Loading overview...</div>
      </div>
    );
  }

  const { kpis } = overview;

  return (
    <div className="page-scroll">
      <header className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">
            Cash flow, spending distribution, and monthly budget pacing
          </p>
        </div>
        <div className="header-actions">
          <MonthSwitcher month={month} onChange={onMonthChange} />
          <button
            type="button"
            className="btn btn-primary"
            onClick={onAddTransaction}
          >
            <Plus size={15} />
            <span>Add Transaction</span>
          </button>
        </div>
      </header>

      {!overview.hasAnyTransactions && (
        <section className="empty-banner">
          <div>
            <h2>Welcome to ClearLedger</h2>
            <p>
              Your local SQLite ledger is ready with starter accounts and categories.
              Add your first transaction, import a CSV statement, or load 6 months of
              sample data to explore charts and budgets right away.
            </p>
          </div>
          <div className="header-actions">
            <button
              type="button"
              id="overview-seed-sample-btn"
              className="btn"
              onClick={() => void onSeedSampleData()}
            >
              <Sparkles size={15} />
              <span>Load Sample Data</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onAddTransaction}
            >
              <Plus size={15} />
              <span>First Transaction</span>
            </button>
          </div>
        </section>
      )}

      {/* KPI Cards */}
      <section className="kpi-grid" aria-label="Key financial metrics">
        <div className="kpi-card">
          <span className="kpi-label">Net Worth</span>
          <span className="kpi-value tabular">
            {formatCurrency(kpis.netWorthCents, currency)}
          </span>
          <div className="kpi-foot">
            <span>Across all active accounts</span>
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Monthly Income</span>
          <span
            className="kpi-value tabular"
            style={{ color: 'var(--positive)' }}
          >
            {formatCurrency(kpis.monthlyIncomeCents, currency)}
          </span>
          <div className="kpi-foot">
            {kpis.incomeDeltaPct !== null ? (
              <span
                className={`pill ${
                  kpis.incomeDeltaPct >= 0 ? 'pill-positive' : 'pill-negative'
                }`}
              >
                {kpis.incomeDeltaPct >= 0 ? (
                  <ArrowUpRight size={12} />
                ) : (
                  <ArrowDownRight size={12} />
                )}
                {Math.abs(kpis.incomeDeltaPct).toFixed(1)}% vs prev
              </span>
            ) : (
              <span>No prior month baseline</span>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Monthly Expenses</span>
          <span className="kpi-value tabular">
            {formatCurrency(kpis.monthlyExpenseCents, currency)}
          </span>
          <div className="kpi-foot">
            {kpis.expenseDeltaPct !== null ? (
              <span
                className={`pill ${
                  kpis.expenseDeltaPct <= 0 ? 'pill-positive' : 'pill-negative'
                }`}
              >
                {kpis.expenseDeltaPct > 0 ? (
                  <ArrowUpRight size={12} />
                ) : (
                  <ArrowDownRight size={12} />
                )}
                {Math.abs(kpis.expenseDeltaPct).toFixed(1)}% vs prev
              </span>
            ) : (
              <span>{kpis.transactionCount} entries this month</span>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Net Cash Flow</span>
          <span
            className="kpi-value tabular"
            style={{
              color:
                kpis.monthlyNetCents >= 0 ? 'var(--positive)' : 'var(--negative)',
            }}
          >
            {formatCurrency(kpis.monthlyNetCents, currency, { signed: true })}
          </span>
          <div className="kpi-foot">
            <span
              className={`pill ${
                kpis.savingsRatePct >= 20
                  ? 'pill-positive'
                  : kpis.savingsRatePct >= 0
                    ? 'pill-neutral'
                    : 'pill-negative'
              }`}
            >
              {kpis.savingsRatePct.toFixed(1)}% savings rate
            </span>
          </div>
        </div>
      </section>

      {/* Main Analytics Row */}
      <section className="overview-grid-main">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">6-Month Cash Flow</h2>
              <span className="card-meta">Income, expenses, and net savings trend</span>
            </div>
            <div className="chart-legend">
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: 'var(--positive)' }}
                />
                Income
              </span>
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: 'var(--negative)' }}
                />
                Expenses
              </span>
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: 'var(--accent)', borderRadius: 99 }}
                />
                Net
              </span>
            </div>
          </div>
          <CashFlowChart data={overview.cashFlow} currency={currency} />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Category Breakdown</h2>
              <span className="card-meta">Where spending went this month</span>
            </div>
          </div>
          <CategoryBreakdown
            items={overview.categoryBreakdown}
            totalExpenseCents={kpis.monthlyExpenseCents}
            currency={currency}
          />
        </div>
      </section>

      {/* Bottom Row: Budget Pulse + Recent Transactions */}
      <section className="overview-grid-bottom">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Budget Pulse</h2>
              <span className="card-meta">Highest utilization categories</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onNavigateBudgets}
            >
              <span>Manage</span>
              <ArrowRight size={14} />
            </button>
          </div>
          <BudgetPulse
            budgets={overview.budgetPulse}
            currency={currency}
            onManageBudgets={onNavigateBudgets}
          />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Transactions</h2>
              <span className="card-meta">Latest ledger activity for this month</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onNavigateLedger}
            >
              <span>View All</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {overview.recentTransactions.length === 0 ? (
            <div className="empty-state">
              <strong>No activity in this month</strong>
              <p>Switch months or add a transaction to populate your ledger.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Payee</th>
                    <th>Category</th>
                    <th className="right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recentTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onEditTransaction(tx)}
                    >
                      <td className="tabular" style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {formatDate(tx.date, dateFormat)}
                      </td>
                      <td>
                        <div className="tx-payee">{tx.payee}</div>
                        <div className="tx-notes">{tx.accountName}</div>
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
                      <td
                        className={`right tabular ${
                          tx.type === 'income'
                            ? 'amount-positive'
                            : tx.type === 'transfer'
                              ? 'amount-transfer'
                              : 'amount-negative'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatCurrency(tx.amountCents, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
