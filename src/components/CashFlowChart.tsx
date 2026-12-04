import { useState } from 'react';
import type { CashFlowPoint } from '../types/domain';
import { formatCurrency } from '../lib/format';

interface CashFlowChartProps {
  data: CashFlowPoint[];
  currency: string;
}

export function CashFlowChart({ data, currency }: CashFlowChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 250;
  const pad = { top: 18, right: 16, bottom: 34, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    10000,
    ...data.flatMap((d) => [d.incomeCents, d.expenseCents]),
  );
  // Round ceiling up to clean tick
  const rawStep = maxVal / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const niceStep = Math.ceil(rawStep / magnitude) * magnitude;
  const yMax = niceStep * 4;

  const ticks = [0, 1, 2, 3, 4].map((i) => i * niceStep);
  const groupW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(24, Math.max(12, groupW * 0.26));
  const barGap = 5;

  const yPos = (val: number) => pad.top + plotH - (Math.max(0, val) / yMax) * plotH;

  const netLinePoints = data
    .map((d, idx) => {
      const cx = pad.left + idx * groupW + groupW / 2;
      const clampedNet = Math.max(0, d.netCents);
      return `${cx},${yPos(clampedNet)}`;
    })
    .join(' ');

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="cashflow-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="cashflow-svg"
        role="img"
        aria-label="6-month cash flow chart showing income and expenses"
      >
        {/* Horizontal gridlines + Y labels */}
        {ticks.map((t) => {
          const y = yPos(t);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={pad.left - 10}
                y={y + 4}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="11"
                className="tabular"
              >
                {formatCurrency(t, currency, { compact: true })}
              </text>
            </g>
          );
        })}

        {/* Grouped bars */}
        {data.map((point, idx) => {
          const cx = pad.left + idx * groupW + groupW / 2;
          const incY = yPos(point.incomeCents);
          const incH = Math.max(0, pad.top + plotH - incY);
          const expY = yPos(point.expenseCents);
          const expH = Math.max(0, pad.top + plotH - expY);
          const isHovered = hoveredIdx === idx;

          return (
            <g
              key={point.month}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              {/* Hover column backdrop */}
              <rect
                x={pad.left + idx * groupW + 4}
                y={pad.top}
                width={Math.max(0, groupW - 8)}
                height={plotH}
                rx={6}
                fill={isHovered ? 'var(--bg-subtle)' : 'transparent'}
              />
              {/* Income bar */}
              <rect
                x={cx - barW - barGap / 2}
                y={incY}
                width={barW}
                height={incH}
                rx={4}
                fill="var(--positive)"
                opacity={isHovered ? 1 : 0.88}
              />
              {/* Expense bar */}
              <rect
                x={cx + barGap / 2}
                y={expY}
                width={barW}
                height={expH}
                rx={4}
                fill="var(--negative)"
                opacity={isHovered ? 1 : 0.84}
              />
              {/* X-axis label */}
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                fontSize="11.5"
                fontWeight={isHovered ? 600 : 500}
              >
                {point.label}
              </text>
            </g>
          );
        })}

        {/* Net savings trend line */}
        {data.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={netLinePoints}
            style={{ pointerEvents: 'none' }}
          />
        )}
        {data.map((point, idx) => {
          const cx = pad.left + idx * groupW + groupW / 2;
          const cy = yPos(Math.max(0, point.netCents));
          return (
            <circle
              key={`dot-${point.month}`}
              cx={cx}
              cy={cy}
              r={hoveredIdx === idx ? 4.5 : 3}
              fill="var(--bg-surface)"
              stroke="var(--accent)"
              strokeWidth={2}
              style={{ pointerEvents: 'none' }}
            />
          );
        })}
      </svg>

      {hovered && (
        <div className="chart-tooltip tabular">
          <div className="chart-tooltip-title">{hovered.month}</div>
          <div className="chart-tooltip-row">
            <span style={{ color: 'var(--text-secondary)' }}>Income</span>
            <span style={{ color: 'var(--positive)', fontWeight: 600 }}>
              {formatCurrency(hovered.incomeCents, currency)}
            </span>
          </div>
          <div className="chart-tooltip-row">
            <span style={{ color: 'var(--text-secondary)' }}>Expenses</span>
            <span style={{ color: 'var(--negative)', fontWeight: 600 }}>
              {formatCurrency(hovered.expenseCents, currency)}
            </span>
          </div>
          <div
            className="chart-tooltip-row"
            style={{
              marginTop: 5,
              paddingTop: 5,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>Net</span>
            <span
              style={{
                color: hovered.netCents >= 0 ? 'var(--positive)' : 'var(--negative)',
                fontWeight: 700,
              }}
            >
              {formatCurrency(hovered.netCents, currency, { signed: true })}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
