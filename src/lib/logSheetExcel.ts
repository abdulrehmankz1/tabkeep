import { formatLogMonth, LogRow, LogSheet, round2 } from './logSheet';
import { isNumericBuiltIn, mergeColumnConfigs, ResolvedColumn, visibleColumns } from './logSheetColumns';
import { buildXlsx, XlsxCell, XlsxSheet } from './xlsxWriter';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const METER_READINGS = new Set(['rhPresent', 'rhPrevious', 'kwhPresent', 'kwhPrevious']);
const ALL_TAB = 'All';

type ExtraColumn = { label: string; value: (sheet: LogSheet) => XlsxCell };

function cell(row: LogRow, column: ResolvedColumn): XlsxCell {
  const key = column.key;
  if (key === 'date') return row.date ? { date: row.date } : null;
  if (key === 'remarks') return row.remarks || null;
  if (isNumericBuiltIn(key)) return row[key];
  const value = row.extra?.[key];
  return typeof value === 'number' || typeof value === 'string' ? value : null;
}

// Meter readings are running counters, so only differences and amounts get a total.
const isTotalled = (column: ResolvedColumn) => column.kind === 'number' && !METER_READINGS.has(column.key);

function columnWidth(header: string, cells: XlsxCell[]): number {
  const longest = cells.reduce<number>((max, c) => {
    const len = c === null ? 0 : typeof c === 'object' ? 8 : String(c).length;
    return Math.max(max, len);
  }, header.length);
  return Math.min(48, Math.max(9, longest + 2));
}

function monthTabLabel(month: string | null): string {
  const [y, m] = (month ?? '').split('-').map(Number);
  return y && m ? `${SHORT_MONTHS[m - 1] ?? ''} ${y}`.trim() : '';
}

function sheetTabName(sheet: LogSheet): string {
  const suffix = monthTabLabel(sheet.month);
  const title = sheet.title.trim();
  if (!suffix) return title;
  if (!title || title.toLowerCase().includes(suffix.toLowerCase())) return title || suffix;
  return `${title.slice(0, 31 - suffix.length - 1).trim()} ${suffix}`;
}

function buildTab(name: string, sheets: LogSheet[], columns: ResolvedColumn[], extras: ExtraColumn[] = []): XlsxSheet {
  const header = [...extras.map((e) => e.label), ...columns.map((c) => c.label)];
  const rows = sheets.flatMap((s) => s.rows.map((r) => [...extras.map((e) => e.value(s)), ...columns.map((c) => cell(r, c))]));
  const offset = extras.length;
  const totals = header.map((_, i): XlsxCell | { sum: number } => {
    if (i === 0) return 'Total';
    const column = columns[i - offset];
    if (!column || !isTotalled(column)) return null;
    return { sum: round2(rows.reduce((acc, r) => acc + (typeof r[i] === 'number' ? (r[i] as number) : 0), 0)) };
  });
  const widths = header.map((h, i) => columnWidth(h, rows.map((r) => r[i])));
  return { name, header, rows, totals, widths };
}

const sheetTab = (sheet: LogSheet) => buildTab(sheetTabName(sheet), [sheet], visibleColumns(sheet.columns));

/** One-tab workbook for a single log sheet. */
export function logSheetToWorkbook(sheet: LogSheet): Uint8Array {
  return buildXlsx([sheetTab(sheet)]);
}

/** Combined "All" tab (with Sheet and Month columns) followed by one tab per sheet. */
export function logSheetsToWorkbook(sheets: LogSheet[], { includeAll = true } = {}): Uint8Array {
  const tabs = sheets.map(sheetTab);
  if (includeAll && sheets.length > 1) {
    const columns = visibleColumns(mergeColumnConfigs(sheets.map((s) => s.columns)));
    const extras: ExtraColumn[] = [
      { label: 'Sheet', value: (s) => s.title || null },
      { label: 'Month', value: (s) => (s.month ? formatLogMonth(s.month) : null) },
    ];
    tabs.unshift(buildTab(ALL_TAB, sheets, columns, extras));
  }
  return buildXlsx(tabs);
}
