import type { RawExpenseRecord } from '../db/repositories/expenses';
import type { RawLogSheetRecord } from '../db/repositories/logSheets';
import type { RawPersonRecord } from '../db/repositories/people';
import type { ThemePreference } from '../store/useSettingsStore';
import { CustomCategory, sanitizeCustomCategories } from './categories';
import { LOG_FIELDS, LogRow, NumericLogField, newRowId } from './logSheet';
import { normalizeColumns, normalizeExtra } from './logSheetColumns';

export const BACKUP_VERSION = 2;

export interface BackupPayload {
  version: number;
  createdAt: string;
  expenses: RawExpenseRecord[];
  people: RawPersonRecord[];
  logSheets?: RawLogSheetRecord[]; // added in v2; v1 backups omit it
  customCategories?: CustomCategory[];
  categoriesSeeded?: boolean;
  settings: { currencyCode: string; themePreference: ThemePreference };
}

function isValidLogSheet(data: unknown): data is RawLogSheetRecord {
  if (!data || typeof data !== 'object') return false;
  const s = data as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    typeof s.title === 'string' &&
    Array.isArray(s.rows) &&
    typeof s.createdAt === 'number' &&
    typeof s.updatedAt === 'number'
  );
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const isInt = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v);
const isOptString = (v: unknown) => v === undefined || v === null || typeof v === 'string';
const isOptBinTime = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0);
const isDateString = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function isValidExpense(v: unknown): boolean {
  return (
    isRecord(v) &&
    isInt(v.amount) &&
    typeof v.category === 'string' &&
    isDateString(v.occurredAt) &&
    isDateString(v.createdAt) &&
    (v.source === 'manual' || v.source === 'ocr') &&
    isOptBinTime(v.deletedAt) &&
    isOptString(v.note) &&
    isOptString(v.receiptImage)
  );
}

function isValidEntry(v: unknown): boolean {
  return (
    isRecord(v) &&
    isInt(v.amount) &&
    (v.amount as number) >= 0 &&
    (v.direction === 'gave' || v.direction === 'received') &&
    isDateString(v.occurredAt) &&
    isDateString(v.createdAt) &&
    isOptString(v.note)
  );
}

function isValidPerson(v: unknown): boolean {
  return (
    isRecord(v) &&
    typeof v.name === 'string' &&
    isOptString(v.phone) &&
    isDateString(v.createdAt) &&
    isOptBinTime(v.deletedAt) &&
    Array.isArray(v.entries) &&
    v.entries.every(isValidEntry)
  );
}

export function isValidBackupPayload(data: unknown): data is BackupPayload {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.version === 'number' &&
    Number.isInteger(d.version) &&
    d.version >= 1 &&
    d.version <= BACKUP_VERSION &&
    Array.isArray(d.expenses) &&
    d.expenses.every(isValidExpense) &&
    Array.isArray(d.people) &&
    d.people.every(isValidPerson) &&
    (d.logSheets === undefined || (Array.isArray(d.logSheets) && d.logSheets.every(isValidLogSheet))) &&
    (d.customCategories === undefined || Array.isArray(d.customCategories)) &&
    typeof d.settings === 'object' &&
    d.settings !== null &&
    typeof (d.settings as Record<string, unknown>).currencyCode === 'string' &&
    ['dark', 'light', 'system'].includes((d.settings as Record<string, unknown>).themePreference as string)
  );
}

export function customCategoriesForRestore(payload: BackupPayload): CustomCategory[] | null {
  if (payload.customCategories === undefined) return null;
  return sanitizeCustomCategories(payload.customCategories);
}

const NUMERIC_FIELDS = LOG_FIELDS.filter((f): f is NumericLogField => f !== 'date' && f !== 'remarks');

// Coerces a backup row into a well-formed LogRow so malformed files can't crash the UI.
function normalizeLogRow(raw: unknown, seenIds: Set<string>): LogRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const row = {} as LogRow;
  for (const f of NUMERIC_FIELDS) {
    const v = r[f];
    row[f] = typeof v === 'number' && Number.isFinite(v) ? v : null;
  }
  row.date = typeof r.date === 'string' ? r.date : null;
  row.remarks = typeof r.remarks === 'string' ? r.remarks : '';
  const extra = normalizeExtra(r.extra);
  if (extra) row.extra = extra;
  row.flags = {};
  if (r.flags && typeof r.flags === 'object') {
    for (const [k, v] of Object.entries(r.flags)) {
      if ((LOG_FIELDS as readonly string[]).includes(k) && (v === 'fixed' || v === 'check')) {
        row.flags[k as keyof LogRow['flags']] = v;
      }
    }
  }
  row.id = typeof r.id === 'string' && r.id && !seenIds.has(r.id) ? r.id : newRowId();
  seenIds.add(row.id);
  return row;
}

// Backup files carry photo URIs only; drop ones that don't resolve on this device. Duplicate sheet ids keep the first.
export function logSheetsForRestore(
  payload: BackupPayload,
  photoExists: (uri: string) => boolean,
): RawLogSheetRecord[] | null {
  if (!payload.logSheets) return null;
  const seenSheets = new Set<string>();
  const sheets: RawLogSheetRecord[] = [];
  for (const s of payload.logSheets) {
    if (seenSheets.has(s.id)) continue;
    seenSheets.add(s.id);
    const seenRows = new Set<string>();
    const { columns: rawColumns, ...rest } = s;
    const columns = normalizeColumns(rawColumns);
    sheets.push({
      ...rest,
      ...(columns ? { columns } : {}),
      month: typeof s.month === 'string' ? s.month : null,
      rows: s.rows.map((r) => normalizeLogRow(r, seenRows)).filter((r): r is LogRow => r !== null),
      imageUri: typeof s.imageUri === 'string' && photoExists(s.imageUri) ? s.imageUri : undefined,
    });
  }
  return sheets;
}
