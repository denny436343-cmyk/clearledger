import type { CategorySpendItem } from '../types/domain';
import { formatCurrency } from '../lib/format';

interface CategoryBreakdownProps {
  items: CategorySpendItem[];
  totalExpenseCents: number;
  currency: string;
}

export function CategoryBreakdown({
  items,
  totalExpenseCents,
  currency,
}: CategoryBreakdownProps) {
  if (items.length === 0 || totalExpenseCents <= 0) {
    return (
      <div className="empty-state">
        <strong>No expenses recorded</strong>
        <p>Spending by category will appear here for the selected month.</p>
      </div>
    );
  }

  const topItems = items.slice(0, 6);
  const restCents = items.slice(6).reduce((s, i) => s + i.totalCents, 0);
  const displayItems: CategorySpendItem[] =
    restCents > 0
      ? [
          ...topItems,
          {
            categoryId: -1,
            categoryName: 'Other Categories',
            color: '#94a3b8',
            totalCents: restCents,
            sharePct: Math.round((restCents / totalExpenseCents) * 1000) / 10,
            transactionCount: items.slice(6).reduce((s, i) => s + i.transactionCount, 0),
          },
        ]
      : topItems;

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="donut-layout">
      <svg
        width={140}
        height={140}
        viewBox="0 0 140 140"
        role="img"
        aria-label="Expense category breakdown donut chart"
      >
        <circle
          cx={70}
          cy={70}
          r={radius}
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth={18}
        />
        {displayItems.map((item) => {
          const frac = item.totalCents / totalExpenseCents;
          const segLen = Math.max(0, frac * circumference - 1.5);
          const dashOffset = -offsetAcc;
          offsetAcc += frac * circumference;
          return (
            <circle
              key={`${item.categoryId ?? 'none'}-${item.categoryName}`}
              cx={70}
              cy={70}
              r={radius}
              fill="none"
              stroke={item.color}
              strokeWidth={18}
              strokeDasharray={`${segLen} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 70 70)"
            />
          );
        })}
        <text
          x={70}
          y={66}
          textAnchor="middle"
          fill="var(--text-muted)"
          fontSize="10.5"
          fontWeight={600}
        >
          SPENT
        </text>
        <text
          x={70}
          y={83}
          textAnchor="middle"
          fill="var(--text-primary)"
          fontSize="13.5"
          fontWeight={700}
          className="tabular"
        >
          {formatCurrency(totalExpenseCents, currency, { compact: true })}
        </text>
      </svg>

      <div className="category-list">
        {displayItems.map((item) => (
          <div
            key={`${item.categoryId ?? 'none'}-${item.categoryName}`}
            className="category-row"
          >
            <span className="swatch" style={{ background: item.color }} />
            <span className="category-name" title={item.categoryName}>
              {item.categoryName}
            </span>
            <span className="category-amount tabular">
              <span>{formatCurrency(item.totalCents, currency)}</span>
              <span className="category-pct">{item.sharePct.toFixed(0)}%</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
