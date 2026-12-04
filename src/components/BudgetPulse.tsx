import type { BudgetWithActual } from '../types/domain';
import { formatCurrency } from '../lib/format';

interface BudgetPulseProps {
  budgets: BudgetWithActual[];
  currency: string;
  onManageBudgets: () => void;
}

export function BudgetPulse({
  budgets,
  currency,
  onManageBudgets,
}: BudgetPulseProps) {
  if (budgets.length === 0) {
    return (
      <div className="empty-state">
        <strong>No budgets set for this month</strong>
        <p>Create category spending limits to track monthly pacing.</p>
        <button
          type="button"
          className="btn btn-sm"
          style={{ marginTop: 12 }}
          onClick={onManageBudgets}
        >
          Set Monthly Budgets
        </button>
      </div>
    );
  }

  return (
    <div className="pulse-list">
      {budgets.slice(0, 6).map((b) => {
        const clampedPct = Math.min(100, Math.max(0, b.percentUsed));
        const fillColor =
          b.percentUsed > 100
            ? 'var(--negative)'
            : b.percentUsed >= 82
              ? 'var(--warning)'
              : 'var(--accent)';

        return (
          <div key={b.id} className="pulse-item">
            <div className="pulse-head">
              <span className="pulse-cat">
                <span className="swatch" style={{ background: b.categoryColor }} />
                <span>{b.categoryName}</span>
              </span>
              <span className="pulse-nums tabular">
                <strong
                  style={{
                    color:
                      b.percentUsed > 100
                        ? 'var(--negative)'
                        : 'var(--text-primary)',
                  }}
                >
                  {formatCurrency(b.spentCents, currency)}
                </strong>{' '}
                / {formatCurrency(b.limitCents, currency)}
              </span>
            </div>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{ width: `${clampedPct}%`, background: fillColor }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
