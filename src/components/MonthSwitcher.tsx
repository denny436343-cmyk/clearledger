import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthHeading, getCurrentMonth, shiftMonthStr } from '../lib/format';

interface MonthSwitcherProps {
  month: string;
  onChange: (month: string) => void;
}

export function MonthSwitcher({ month, onChange }: MonthSwitcherProps) {
  const current = getCurrentMonth();
  const isCurrent = month === current;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <div className="month-switcher">
        <button
          type="button"
          className="month-btn"
          aria-label="Previous month"
          onClick={() => onChange(shiftMonthStr(month, -1))}
        >
          <ChevronLeft size={16} />
        </button>
        <span className="month-label tabular">{formatMonthHeading(month)}</span>
        <button
          type="button"
          className="month-btn"
          aria-label="Next month"
          onClick={() => onChange(shiftMonthStr(month, 1))}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      {!isCurrent && (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onChange(current)}
        >
          This Month
        </button>
      )}
    </div>
  );
}
