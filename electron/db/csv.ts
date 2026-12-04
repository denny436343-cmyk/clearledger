import type {
  TransactionStatus,
  TransactionType,
  TransactionWithRelations,
} from '../../src/types/domain';

export interface ParsedCsvTransaction {
  date: string;
  payee: string;
  type: TransactionType;
  amountCents: number;
  categoryName: string;
  accountName: string;
  status: TransactionStatus;
  notes: string;
}

const CSV_HEADERS = [
  'date',
  'payee',
  'type',
  'amount',
  'category',
  'account',
  'status',
  'notes',
] as const;

export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeTransactionsToCsv(
  transactions: TransactionWithRelations[],
): string {
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const tx of transactions) {
    const signedAmount =
      tx.type === 'expense'
        ? -(tx.amountCents / 100)
        : tx.amountCents / 100;
    const row = [
      tx.date,
      tx.payee,
      tx.type,
      signedAmount.toFixed(2),
      tx.categoryName ?? '',
      tx.accountName,
      tx.status,
      tx.notes,
    ].map((cell) => escapeCsvField(String(cell)));
    lines.push(row.join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes, and CRLF/LF.
 */
export function parseCsvMatrix(content: string): string[][] {
  const input = content.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim();
  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return isValidCalendarDate(Number(y), Number(m), Number(d)) ? `${y}-${m}-${d}` : null;
  }

  // MM/DD/YYYY or MM-DD-YYYY
  const usMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (usMatch) {
    const m = usMatch[1].padStart(2, '0');
    const d = usMatch[2].padStart(2, '0');
    const y = usMatch[3];
    return isValidCalendarDate(Number(y), Number(m), Number(d)) ? `${y}-${m}-${d}` : null;
  }

  return null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function parseTransactionsCsv(content: string): {
  rows: ParsedCsvTransaction[];
  errors: string[];
} {
  const matrix = parseCsvMatrix(content);
  if (matrix.length < 2) {
    return { rows: [], errors: ['CSV file must include a header row and at least one data row.'] };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const findCol = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.includes(h));

  const dateCol = findCol(['date', 'transaction date', 'posted date']);
  const payeeCol = findCol(['payee', 'description', 'merchant', 'name', 'title']);
  const amountCol = findCol(['amount', 'value', 'total']);
  const typeCol = findCol(['type', 'kind', 'transaction type']);
  const categoryCol = findCol(['category', 'category name']);
  const accountCol = findCol(['account', 'account name']);
  const statusCol = findCol(['status', 'state']);
  const notesCol = findCol(['notes', 'memo', 'comment']);

  if (dateCol === -1 || payeeCol === -1 || amountCol === -1) {
    return {
      rows: [],
      errors: [
        'CSV header must contain at least Date, Payee (or Description), and Amount columns.',
      ],
    };
  }

  const rows: ParsedCsvTransaction[] = [];
  const errors: string[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const record = matrix[i];
    const lineNo = i + 1;
    const rawDate = record[dateCol] ?? '';
    const date = normalizeDate(rawDate);
    if (!date) {
      errors.push(`Row ${lineNo}: invalid date "${rawDate}".`);
      continue;
    }

    const payee = (record[payeeCol] ?? '').trim();
    if (!payee) {
      errors.push(`Row ${lineNo}: missing payee/description.`);
      continue;
    }

    const rawAmount = (record[amountCol] ?? '')
      .trim()
      .replace(/[$,₹€£¥₩\s]/g, '');
    const numeric = Number(rawAmount);
    if (!Number.isFinite(numeric) || numeric === 0) {
      errors.push(`Row ${lineNo}: invalid amount "${record[amountCol] ?? ''}".`);
      continue;
    }

    const rawType = typeCol >= 0 ? (record[typeCol] ?? '').trim().toLowerCase() : '';
    let type: TransactionType;
    if (rawType === 'income' || rawType === 'expense' || rawType === 'transfer') {
      type = rawType;
    } else {
      type = numeric < 0 ? 'expense' : 'income';
    }

    const rawStatus = statusCol >= 0 ? (record[statusCol] ?? '').trim().toLowerCase() : '';
    const status: TransactionStatus = rawStatus === 'pending' ? 'pending' : 'cleared';

    rows.push({
      date,
      payee,
      type,
      amountCents: Math.round(Math.abs(numeric) * 100),
      categoryName: categoryCol >= 0 ? (record[categoryCol] ?? '').trim() : '',
      accountName: accountCol >= 0 ? (record[accountCol] ?? '').trim() : '',
      status,
      notes: notesCol >= 0 ? (record[notesCol] ?? '').trim() : '',
    });
  }

  return { rows, errors };
}
