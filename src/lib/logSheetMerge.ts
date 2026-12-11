import { LogRow, METER_GROUPS, newRowId, withRecomputedDiffs } from './logSheet';

const EPS = 0.005;

export interface AppendResult {
  rows: LogRow[];
  added: number;
  duplicates: number;
  firstAddedId: string | null;
}

const VALUE_FIELDS = ['rhPresent', 'rhPrevious', 'kwhPresent', 'kwhPrevious', 'diesel', 'maintenance', 'cost'] as const;

export function isEmptyLogRow(row: LogRow): boolean {
  if (VALUE_FIELDS.some((f) => row[f] !== null) || row.remarks.trim()) return false;
  return !Object.values(row.extra ?? {}).some((v) => v !== null && v !== '');
}

function addDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

// Links a row's Previous readings to the Present readings of the row before it.
function chainMeters(prev: LogRow, row: LogRow): LogRow {
  const next: LogRow = { ...row, flags: { ...row.flags } };
  for (const g of METER_GROUPS) {
    const present = prev[g.present];
    if (present === null) continue;
    const read = next[g.previous];
    if (read !== null && Math.abs(read - present) < EPS) continue;
    next[g.previous] = present;
    next.flags[g.previous] = read === null ? 'fixed' : 'check';
  }
  const recomputed = withRecomputedDiffs(next);
  for (const g of METER_GROUPS) {
    const d = recomputed[g.diff];
    if (d === next[g.diff]) continue;
    next[g.diff] = d;
    if (next.flags[g.diff] !== 'check') next.flags[g.diff] = 'fixed';
  }
  return next;
}

/** Appends rows scanned from a further page below the existing ones. */
export function appendScannedRows(base: LogRow[], incoming: LogRow[], opts: { chain?: boolean } = {}): AppendResult {
  const rows = [...base];
  const ids = new Set(base.map((r) => r.id));
  const newIds = new Set<string>();
  let lastDate = [...base].reverse().find((r) => r.date)?.date ?? null;
  let duplicates = 0;

  for (const source of incoming) {
    let row: LogRow = {
      ...source,
      flags: { ...source.flags },
      extra: source.extra ? { ...source.extra } : undefined,
    };
    if (!row.extra) delete row.extra;
    if (!row.date && lastDate) {
      row.date = addDay(lastDate);
      row.flags.date = 'fixed';
    }
    if (row.date) lastDate = row.date;

    const existing = row.date ? rows.findIndex((r) => r.date === row.date && !newIds.has(r.id)) : -1;
    if (existing >= 0) {
      if (!isEmptyLogRow(rows[existing])) {
        duplicates += 1;
        continue;
      }
      row = { ...row, id: rows[existing].id };
      rows[existing] = row;
    } else {
      if (ids.has(row.id)) row.id = newRowId();
      rows.push(row);
    }
    ids.add(row.id);
    newIds.add(row.id);
  }

  const firstIndex = rows.findIndex((r) => newIds.has(r.id));
  if (opts.chain !== false && firstIndex > 0) rows[firstIndex] = chainMeters(rows[firstIndex - 1], rows[firstIndex]);

  return {
    rows,
    added: newIds.size,
    duplicates,
    firstAddedId: firstIndex >= 0 ? rows[firstIndex].id : null,
  };
}
