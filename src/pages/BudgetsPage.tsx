import { useState } from 'react';
import { Copy, Plus, Trash2, Check, Pencil } from 'lucide-react';
import type {
  AppSettings,
  BudgetWithActual,
  CategoryWithStats,
} from '../types/domain';
import { formatCurrency, parseAmountInputToCents } from '../lib/format';
import { MonthSwitcher } from '../components/MonthSwitcher';

interface BudgetsPageProps {
  month: string;
  budgets: BudgetWithActual[];
  categories: CategoryWithStats[];
  settings: AppSettings;
  onMonthChange: (month: string) => void;
  onUpsertBudget: (categoryId: number, limitCents: number) => Promise<void>;
  onDeleteBudget: (id: number) => Promise<void>;
  onCopyPrevious: () => Promise<void>;
}

export function BudgetsPage({
  month,
  budgets,
  categories,
  settings,
  onMonthChange,
  onUpsertBudget,
  onDeleteBudget,
  onCopyPrevious,
}: BudgetsPageProps) {
  const expenseCategories = categories.filter(
    (c) => !c.archived && c.kind === 'expense',
  );
  const budgetedCatIds = new Set(budgets.map((b) => b.categoryId));
  const availableCategories = expenseCategories.filter(
    (c) => !budgetedCatIds.has(c.id),
  );

  const [newCategoryId, setNewCategoryId] = useState<string>('');
  const [newLimit, setNewLimit] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');

  const totalBudgeted = budgets.reduce((s, b) => s + b.limitCents, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spentCents, 0);
  const totalRemaining = totalBudgeted - totalSpent;
  const overallPct =
    totalBudgeted > 0 ? Math.min(100, (totalSpent / totalBudgeted) * 100) : 0;

  async function handleAddBudget(e: React.FormEvent) {
    e.preventDefault();
    const cid = Number(newCategoryId || availableCategories[0]?.id || 0);
    const cents = parseAmountInputToCents(newLimit);
    if (!cid || cents === null || cents < 0) return;
    await onUpsertBudget(cid, cents);
    setNewCategoryId('');
    setNewLimit('');
  }

  async function handleInlineSave(b: BudgetWithActual) {
    const cents = parseAmountInputToCents(editValue);
    if (cents === null || cents < 0) return;
    await onUpsertBudget(b.categoryId, cents);
    setEditingId(null);
  }

  return (
    <div className="page-scroll">
      <header className="page-header">
        <div>
          <h1 className="page-title">Monthly Budgets</h1>
          <p className="page-subtitle">
            Plan monthly category envelopes and track real-time spending pacing
          </p>
        </div>
        <div className="header-actions">
          <MonthSwitcher month={month} onChange={onMonthChange} />
          <button
            type="button"
            className="btn"
            onClick={() => void onCopyPrevious()}
          >
            <Copy size={15} />
            <span>Copy Previous Month</span>
          </button>
        </div>
      </header>

      {/* Overall Summary */}
      <section className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="kpi-card">
          <span className="kpi-label">Total Budgeted</span>
          <span className="kpi-value tabular">
            {formatCurrency(totalBudgeted, settings.currency)}
          </span>
          <span className="kpi-foot">{budgets.length} budgeted categories</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Spent in Budgeted Categories</span>
          <span className="kpi-value tabular">
            {formatCurrency(totalSpent, settings.currency)}
          </span>
          <div className="meter-track" style={{ marginTop: 4 }}>
            <div
              className="meter-fill"
              style={{
                width: `${overallPct}%`,
                background:
                  totalSpent > totalBudgeted ? 'var(--negative)' : 'var(--accent)',
              }}
            />
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Remaining</span>
          <span
            className="kpi-value tabular"
            style={{
              color:
                totalRemaining >= 0 ? 'var(--positive)' : 'var(--negative)',
            }}
          >
            {formatCurrency(totalRemaining, settings.currency, { signed: true })}
          </span>
          <span className="kpi-foot">
            {totalRemaining >= 0 ? 'On track for this month' : 'Over monthly plan'}
          </span>
        </div>
      </section>

      {/* Add Budget Form */}
      {availableCategories.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <form
            onSubmit={handleAddBudget}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(200px, 1.2fr) minmax(160px, 1fr) auto',
              gap: 12,
              alignItems: 'end',
            }}
          >
            <label className="field">
              <span className="field-label">Expense Category</span>
              <select
                className="select"
                value={newCategoryId || String(availableCategories[0]?.id ?? '')}
                onChange={(e) => setNewCategoryId(e.target.value)}
              >
                {availableCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">Monthly Limit</span>
              <input
                className="input tabular"
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 500.00"
                value={newLimit}
                onChange={(e) => setNewLimit(e.target.value)}
                required
              />
            </label>

            <button type="submit" className="btn btn-primary">
              <Plus size={15} />
              <span>Set Budget</span>
            </button>
          </form>
        </div>
      )}

      {/* Budgets List */}
      <div className="card">
        {budgets.length === 0 ? (
          <div className="empty-state">
            <strong>No budgets configured for {month}</strong>
            <p>
              Set a monthly limit above or copy budgets from the previous month.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Progress</th>
                  <th className="right">Spent</th>
                  <th className="right">Limit</th>
                  <th className="right">Remaining</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((b) => {
                  const isEditing = editingId === b.id;
                  const pct = Math.min(100, Math.max(0, b.percentUsed));
                  const barColor =
                    b.percentUsed > 100
                      ? 'var(--negative)'
                      : b.percentUsed >= 82
                        ? 'var(--warning)'
                        : 'var(--accent)';

                  return (
                    <tr key={b.id}>
                      <td>
                        <span className="pulse-cat">
                          <span
                            className="swatch"
                            style={{ background: b.categoryColor }}
                          />
                          {b.categoryName}
                        </span>
                      </td>
                      <td style={{ minWidth: 200 }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <div className="meter-track" style={{ flex: 1 }}>
                            <div
                              className="meter-fill"
                              style={{ width: `${pct}%`, background: barColor }}
                            />
                          </div>
                          <span
                            className="tabular"
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              minWidth: 42,
                              textAlign: 'right',
                              color:
                                b.percentUsed > 100
                                  ? 'var(--negative)'
                                  : 'var(--text-secondary)',
                            }}
                          >
                            {b.percentUsed.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="right tabular">
                        {formatCurrency(b.spentCents, settings.currency)}
                      </td>
                      <td className="right tabular">
                        {isEditing ? (
                          <input
                            className="input tabular"
                            style={{ width: 110, height: 30, textAlign: 'right' }}
                            type="number"
                            step="0.01"
                            min="0"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleInlineSave(b);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                          />
                        ) : (
                          <strong>{formatCurrency(b.limitCents, settings.currency)}</strong>
                        )}
                      </td>
                      <td
                        className="right tabular"
                        style={{
                          fontWeight: 650,
                          color:
                            b.remainingCents >= 0
                              ? 'var(--positive)'
                              : 'var(--negative)',
                        }}
                      >
                        {formatCurrency(b.remainingCents, settings.currency, {
                          signed: true,
                        })}
                      </td>
                      <td className="right" style={{ whiteSpace: 'nowrap' }}>
                        {isEditing ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Save budget limit"
                            onClick={() => void handleInlineSave(b)}
                          >
                            <Check size={15} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit ${b.categoryName} budget`}
                            onClick={() => {
                              setEditingId(b.id);
                              setEditValue((b.limitCents / 100).toFixed(2));
                            }}
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn danger"
                          aria-label={`Delete ${b.categoryName} budget`}
                          onClick={() => void onDeleteBudget(b.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
