import { LogRow, LogSheet, LogSheetDraft } from './logSheet';
import { LogColumnConfig } from './logSheetColumns';
import { appendScannedRows } from './logSheetMerge';

export interface MergedSheets {
  draft: LogSheetDraft;
  duplicates: number;
  firstDate: string | null;
  lastDate: string | null;
}

export function sheetDateRange(rows: LogRow[]): { first: string | null; last: string | null } {
  const dates = rows.map((r) => r.date).filter((d): d is string => !!d).sort();
  return { first: dates[0] ?? null, last: dates[dates.length - 1] ?? null };
}

/** Orders sheets by their earliest entry date, falling back to creation time. */
export function sortSheetsForMerge<T extends Pick<LogSheet, 'rows' | 'createdAt'>>(sheets: T[]): T[] {
  return [...sheets].sort((a, b) => {
    const da = sheetDateRange(a.rows).first;
    const db = sheetDateRange(b.rows).first;
    if (da && db && da !== db) return da < db ? -1 : 1;
    if (da && !db) return -1;
    if (!da && db) return 1;
    return a.createdAt - b.createdAt;
  });
}

/** First sheet's column config plus any custom columns the other sheets add. */
export function unionColumns(configs: (LogColumnConfig | undefined)[]): LogColumnConfig | undefined {
  const [first, ...rest] = configs;
  let merged = first;
  for (const config of rest) {
    for (const column of config?.custom ?? []) {
      const base = merged ?? { builtIn: {}, custom: [] };
      if (base.custom.some((c) => c.id === column.id)) continue;
      merged = {
        ...base,
        custom: [...base.custom, column],
        order: base.order ? [...base.order, column.id] : undefined,
      };
    }
  }
  return merged;
}

const cloneRow = (row: LogRow): LogRow => ({
  ...row,
  flags: { ...row.flags },
  ...(row.extra ? { extra: { ...row.extra } } : {}),
});

/** Combines sheets (in the given order) into one new sheet draft. */
export function mergeSheets(sheets: LogSheet[], title: string): MergedSheets {
  let rows: LogRow[] = (sheets[0]?.rows ?? []).map(cloneRow);
  let duplicates = 0;
  for (const sheet of sheets.slice(1)) {
    const result = appendScannedRows(rows, sheet.rows);
    rows = result.rows;
    duplicates += result.duplicates;
  }
  const { first, last } = sheetDateRange(rows);
  const draft: LogSheetDraft = {
    title: title.trim() || sheets[0]?.title || 'Log sheet',
    month: sheets[0]?.month ?? first?.slice(0, 7) ?? null,
    rows,
    columns: unionColumns(sheets.map((s) => s.columns)),
  };
  if (sheets[0]?.imageUri) draft.imageUri = sheets[0].imageUri;
  return { draft, duplicates, firstDate: first, lastDate: last };
}
