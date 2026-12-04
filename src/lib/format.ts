import type { AppSettings } from '../types/domain';

export function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

export function shiftMonthStr(month: string, delta: number): string {
  const [yStr, mStr] = month.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthHeading(month: string): string {
  const [yStr, mStr] = month.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function formatCurrency(
  cents: number,
  currency = 'USD',
  options?: { signed?: boolean; compact?: boolean },
): string {
  const amount = cents / 100;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    const formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: options?.compact ? 'compact' : 'standard',
      maximumFractionDigits: options?.compact ? 1 : 2,
      signDisplay: options?.signed ? 'exceptZero' : 'auto',
    });
    return formatter.format(amount);
  } catch {
    const sign = options?.signed && amount > 0 ? '+' : '';
    return `${sign}${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(
  isoDate: string,
  dateFormat: AppSettings['dateFormat'] = 'YYYY-MM-DD',
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, y, m, d] = match;
  if (dateFormat === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (dateFormat === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
  return isoDate;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function parseAmountInputToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,₹€£¥₩\s]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100);
}
