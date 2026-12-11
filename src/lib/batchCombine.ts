import { LogRow, METER_GROUPS, withRecomputedDiffs } from './logSheet';
import { appendScannedRows } from './logSheetMerge';

const EPS = 0.005;

export interface CombineResult {
  rows: LogRow[];
  added: number;
  duplicates: number;
}

const byDate = (a: LogRow, b: LogRow) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : 0);

const isSorted = (rows: LogRow[]) => rows.every((r, i) => i === 0 || r.date! >= rows[i - 1].date!);

// Links Previous to the prior row's Present only where Previous was empty or filled in by us; a differing read is flagged.
function softChain(prev: LogRow, row: LogRow): LogRow {
  let next: LogRow = { ...row, flags: { ...row.flags } };
  for (const g of METER_GROUPS) {
    const present = prev[g.present];
    if (present === null) continue;
    const read = next[g.previous];
    if (read !== null && Math.abs(read - present) < EPS) continue;
    if (read === null || next.flags[g.previous] === 'fixed') {
      next[g.previous] = present;
      next.flags[g.previous] = 'fixed';
      const diff = withRecomputedDiffs(next)[g.diff];
      if (diff !== next[g.diff]) {
        next = { ...next, [g.diff]: diff };
        if (next.flags[g.diff] !== 'check') next.flags[g.diff] = 'fixed';
      }
    } else {
      next.flags[g.previous] = 'check';
    }
  }
  return next;
}

/** Merges a further page into a combined sheet, keeping rows in date order when every row has a date. */
export function combinePageRows(base: LogRow[], incoming: LogRow[]): CombineResult {
  const appended = appendScannedRows(base, incoming);
  const dated = appended.rows.every((r) => r.date);
  if (!dated || isSorted(appended.rows)) return appended;

  // A retried earlier page lands in the middle: sort, then re-link Previous across each page boundary.
  const unchained = appendScannedRows(base, incoming, { chain: false });
  const baseIds = new Set(base.map((r) => r.id));
  const rows = unchained.rows.map((r, i) => ({ r, i })).sort((a, b) => byDate(a.r, b.r) || a.i - b.i).map(({ r }) => r);
  for (let i = 1; i < rows.length; i++) {
    if (baseIds.has(rows[i].id) !== baseIds.has(rows[i - 1].id)) rows[i] = softChain(rows[i - 1], rows[i]);
  }
  return { rows, added: unchained.added, duplicates: unchained.duplicates };
}
