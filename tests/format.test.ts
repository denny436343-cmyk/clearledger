import { describe, it, expect } from 'vitest';
import {
  formatBytes,
  formatCurrency,
  formatDate,
  parseAmountInputToCents,
  shiftMonthStr,
} from '../src/lib/format';

describe('format helpers', () => {
  it('formats currency values cleanly with optional sign including INR', () => {
    expect(formatCurrency(123456, 'USD')).toBe('$1,234.56');
    expect(formatCurrency(-5000, 'USD')).toBe('-$50.00');
    expect(formatCurrency(5000, 'USD', { signed: true })).toBe('+$50.00');
    expect(formatCurrency(12345600, 'INR')).toBe('₹1,23,456.00');
  });

  it('formats dates across all supported user formats', () => {
    expect(formatDate('2026-08-05', 'YYYY-MM-DD')).toBe('2026-08-05');
    expect(formatDate('2026-08-05', 'MM/DD/YYYY')).toBe('08/05/2026');
    expect(formatDate('2026-08-05', 'DD/MM/YYYY')).toBe('05/08/2026');
  });

  it('shifts month strings across year boundaries', () => {
    expect(shiftMonthStr('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthStr('2026-12', 1)).toBe('2027-01');
  });

  it('parses user currency inputs including INR and formats byte sizes', () => {
    expect(parseAmountInputToCents('$1,234.56')).toBe(123456);
    expect(parseAmountInputToCents('₹1,23,456.50')).toBe(12345650);
    expect(parseAmountInputToCents('  ')).toBeNull();
    expect(parseAmountInputToCents('abc')).toBeNull();
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(4096)).toBe('4.0 KB');
  });
});
