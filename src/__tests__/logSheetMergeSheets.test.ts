import { emptyLogRow, LogRow, LogSheet } from '../lib/logSheet';
import { mergeSheets, sortSheetsForMerge, unionColumns } from '../lib/logSheetMergeSheets';

function row(date: string | null, rhPrev: number | null, rhPres: number | null, extra?: LogRow['extra']): LogRow {
  return {
    ...emptyLogRow(date),
    rhPrevious: rhPrev,
    rhPresent: rhPres,
    rhDiff: rhPrev !== null && rhPres !== null ? rhPres - rhPrev : null,
    ...(extra ? { extra } : {}),
  };
}

function sheet(id: string, rows: LogRow[], extra: Partial<LogSheet> = {}): LogSheet {
  return { id, title: `Sheet ${id}`, month: '2025-06', rows, createdAt: 0, updatedAt: 0, ...extra };
}

const days = (from: number, to: number, start = 100) =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const d = String(from + i).padStart(2, '0');
    return row(`2025-06-${d}`, start + i * 5, start + (i + 1) * 5);
  });

describe('sortSheetsForMerge', () => {
  it('orders by earliest date, then createdAt for undated sheets', () => {
    const page2 = sheet('b', days(11, 20), { createdAt: 1 });
    const page1 = sheet('a', days(1, 10), { createdAt: 2 });
    const undatedOld = sheet('c', [row(null, 1, 2)], { createdAt: 3 });
    const undatedNew = sheet('d', [row(null, 1, 2)], { createdAt: 4 });
    expect(sortSheetsForMerge([undatedNew, page2, undatedOld, page1]).map((s) => s.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('uses the earliest date even when rows are out of order', () => {
    const a = sheet('a', [row('2025-06-20', 1, 2), row('2025-06-05', 1, 2)]);
    const b = sheet('b', [row('2025-06-10', 1, 2)]);
    expect(sortSheetsForMerge([b, a]).map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe('mergeSheets', () => {
  it('combines pages into one sheet with all entries in order', () => {
    const res = mergeSheets([sheet('a', days(1, 10)), sheet('b', days(11, 20, 150))], 'June');
    expect(res.draft.rows).toHaveLength(20);
    expect(res.draft.rows.map((r) => r.date)).toEqual(days(1, 20).map((r) => r.date));
    expect(res.draft.title).toBe('June');
    expect(res.draft.month).toBe('2025-06');
    expect(res.firstDate).toBe('2025-06-01');
    expect(res.lastDate).toBe('2025-06-20');
    expect(res.duplicates).toBe(0);
  });

  it('skips duplicate dates and counts them', () => {
    const res = mergeSheets([sheet('a', days(1, 10)), sheet('b', days(9, 12, 140))], '');
    expect(res.draft.rows).toHaveLength(12);
    expect(res.duplicates).toBe(2);
    expect(res.draft.title).toBe('Sheet a');
  });

  it('chains Previous of the next page to the last Present and recomputes diffs', () => {
    const res = mergeSheets([sheet('a', [row('2025-06-10', 100, 108)]), sheet('b', [row('2025-06-11', 110, 115)])], 'x');
    const second = res.draft.rows[1];
    expect(second.rhPrevious).toBe(108);
    expect(second.rhDiff).toBe(7);
    expect(second.flags.rhPrevious).toBe('check');
  });

  it('does not mutate the source sheets', () => {
    const a = sheet('a', days(1, 2));
    const b = sheet('b', [row('2025-06-03', 999, 1000)]);
    const before = JSON.stringify([a, b]);
    mergeSheets([a, b], 'x');
    expect(JSON.stringify([a, b])).toBe(before);
  });

  it('unions columns: keeps the first config and adds missing custom columns', () => {
    const fuel = { id: 'c_fuel', label: 'Fuel', kind: 'number' as const };
    const note = { id: 'c_note', label: 'Note', kind: 'text' as const };
    const a = sheet('a', [row('2025-06-01', 1, 2, { c_fuel: 3 })], {
      columns: { builtIn: { diesel: { hidden: true } }, custom: [fuel], order: ['c_fuel'] },
    });
    const b = sheet('b', [row('2025-06-02', 2, 4, { c_note: 'ok' })], { columns: { builtIn: {}, custom: [fuel, note] } });
    const res = mergeSheets([a, b], 'x');
    expect(res.draft.columns?.builtIn).toEqual({ diesel: { hidden: true } });
    expect(res.draft.columns?.custom.map((c) => c.id)).toEqual(['c_fuel', 'c_note']);
    expect(res.draft.columns?.order).toEqual(['c_fuel', 'c_note']);
    expect(res.draft.rows[1].extra).toEqual({ c_note: 'ok' });
  });

  it('keeps the first sheet photo', () => {
    const res = mergeSheets([sheet('a', days(1, 1), { imageUri: 'file:///a.jpg' }), sheet('b', days(2, 2))], 'x');
    expect(res.draft.imageUri).toBe('file:///a.jpg');
  });
});

describe('unionColumns', () => {
  it('returns undefined when every sheet uses default columns', () => {
    expect(unionColumns([undefined, undefined])).toBeUndefined();
  });

  it('adds custom columns when the first sheet uses defaults', () => {
    const col = { id: 'c_x', label: 'X', kind: 'number' as const };
    expect(unionColumns([undefined, { builtIn: {}, custom: [col] }])).toEqual({ builtIn: {}, custom: [col], order: undefined });
  });
});
