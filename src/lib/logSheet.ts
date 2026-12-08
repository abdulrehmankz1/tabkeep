import type { LogColumnConfig } from './logSheetColumns';

export const LOG_FIELDS = [
  'date',
  'rhPresent',
  'rhPrevious',
  'rhDiff',
  'kwhPresent',
  'kwhPrevious',
  'kwhDiff',
  'diesel',
  'maintenance',
  'cost',
  'remarks',
] as const;

export type LogField = (typeof LOG_FIELDS)[number];
export type NumericLogField = Exclude<LogField, 'date' | 'remarks'>;
export type CellFlag = 'fixed' | 'check';

export interface LogRow {
  id: string;
  date: string | null; // yyyy-mm-dd
  rhPresent: number | null;
  rhPrevious: number | null;
  rhDiff: number | null;
  kwhPresent: number | null;
  kwhPrevious: number | null;
  kwhDiff: number | null;
  diesel: number | null;
  maintenance: number | null;
  cost: number | null;
  remarks: string;
  flags: Partial<Record<LogField, CellFlag>>;
  /** Values of custom columns, keyed by column id. */
  extra?: Record<string, number | string | null>;
}

export interface LogSheet {
  id: string;
  title: string;
  month: string | null; // yyyy-mm
  rows: LogRow[];
  imageUri?: string;
  /** Column customisation; undefined means the default columns. */
  columns?: LogColumnConfig;
  createdAt: number;
  updatedAt: number;
}

export type LogSheetDraft = Omit<LogSheet, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

export const COLUMN_LABELS: Record<LogField, string> = {
  date: 'Date',
  rhPresent: 'Present R/H',
  rhPrevious: 'Previous R/H',
  rhDiff: 'Difference',
  kwhPresent: 'Present amount',
  kwhPrevious: 'Previous amount',
  kwhDiff: 'Difference',
  diesel: 'Benefit',
  maintenance: 'Maintenance',
  cost: 'Cost',
  remarks: 'Remarks',
};

export const METER_GROUPS = [
  { present: 'rhPresent', previous: 'rhPrevious', diff: 'rhDiff' },
  { present: 'kwhPresent', previous: 'kwhPrevious', diff: 'kwhDiff' },
] as const;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const round2 = (n: number) => {
  const scaled = Math.abs(n) * 100;
  const rounded = Math.round(scaled * (1 + Number.EPSILON * 4));
  return (n < 0 ? -rounded : rounded) / 100;
};

export function formatLogNumber(value: number | null): string {
  return value === null ? '' : String(round2(value));
}

export function formatLogMonth(month: string | null): string {
  if (!month) return 'Unknown month';
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1] ?? ''} ${y}`.trim();
}

export function formatLogDate(date: string | null): string {
  if (!date) return '—';
  const [y, m, d] = date.split('-');
  return `${d}-${m}-${y.slice(2)}`;
}

/** Returns null for empty, undefined for unparseable (e.g. "." mid-typing). */
export function parseLogNumber(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  // A single comma followed by 1-2 digits is a decimal comma ("4,5"); otherwise commas are grouping ("4,460").
  const normalized = !t.includes('.') && /^[^,]*,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalized)) return undefined;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

export function parseLogDateInput(text: string, month: string | null): string | null {
  const parts = text.split(/\D+/).filter(Boolean).map(Number);
  if (parts.length === 0) return null;
  const [fallbackY, fallbackM] = (month ?? '').split('-').map(Number);
  const day = parts[0];
  const mon = parts[1] ?? fallbackM;
  let year = parts[2] ?? fallbackY;
  if (year < 100) year += 2000;
  if (!day || !mon || !year || mon > 12) return null;
  if (day > new Date(Date.UTC(year, mon, 0)).getUTCDate()) return null;
  return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function withRecomputedDiffs(row: LogRow): LogRow {
  const next = { ...row };
  for (const g of METER_GROUPS) {
    const p = next[g.present];
    const q = next[g.previous];
    next[g.diff] = p !== null && q !== null ? round2(p - q) : null;
  }
  return next;
}

export interface LogTotals {
  rhRun: number;
  kwhRun: number;
  diesel: number;
  maintenance: number;
  cost: number;
}

export function computeLogTotals(rows: LogRow[]): LogTotals {
  const sum = (field: NumericLogField) => round2(rows.reduce((acc, r) => acc + (r[field] ?? 0), 0));
  return {
    rhRun: sum('rhDiff'),
    kwhRun: sum('kwhDiff'),
    diesel: sum('diesel'),
    maintenance: sum('maintenance'),
    cost: sum('cost'),
  };
}

export const newRowId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function emptyLogRow(date: string | null = null): LogRow {
  return {
    id: newRowId(),
    date,
    rhPresent: null,
    rhPrevious: null,
    rhDiff: null,
    kwhPresent: null,
    kwhPrevious: null,
    kwhDiff: null,
    diesel: null,
    maintenance: null,
    cost: null,
    remarks: '',
    flags: {},
  };
}

function csvField(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function logSheetToCsv(sheet: LogSheet): string {
  const header = LOG_FIELDS.map((f) => COLUMN_LABELS[f]);
  const rows = sheet.rows.map((r) =>
    LOG_FIELDS.map((f) => {
      if (f === 'date') return formatLogDate(r.date);
      if (f === 'remarks') return r.remarks;
      return formatLogNumber(r[f]);
    }),
  );
  return [header, ...rows].map((row) => row.map(csvField).join(',')).join('\n');
}
