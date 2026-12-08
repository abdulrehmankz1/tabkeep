import { emptyLogRow, LogRow } from '../lib/logSheet';
import { appendScannedRows } from '../lib/logSheetMerge';

function row(date: string | null, rhPrev: number | null, rhPres: number | null, extra?: LogRow['extra']): LogRow {
  return {
    ...emptyLogRow(date),
    rhPrevious: rhPrev,
    rhPresent: rhPres,
    rhDiff: rhPrev !== null && rhPres !== null ? rhPres - rhPrev : null,
    ...(extra ? { extra } : {}),
  };
}

describe('appendScannedRows', () => {
  it('appends rows below an empty base unchanged', () => {
    const incoming = [row('2026-03-01', 10, 12), row('2026-03-02', 12, 15)];
    const res = appendScannedRows([], incoming);
    expect(res.rows).toHaveLength(2);
    expect(res.added).toBe(2);
    expect(res.duplicates).toBe(0);
    expect(res.firstAddedId).toBe(incoming[0].id);
    expect(res.rows[0].flags).toEqual({});
  });

  it('chains the first appended row to the last base Present', () => {
    const base = [row('2026-03-14', 100, 108)];
    const res = appendScannedRows(base, [row('2026-03-15', null, 115), row('2026-03-16', 115, 120)]);
    expect(res.rows).toHaveLength(3);
    expect(res.rows[1].rhPrevious).toBe(108);
    expect(res.rows[1].flags.rhPrevious).toBe('fixed');
    expect(res.rows[1].rhDiff).toBe(7);
    expect(res.rows[2].flags).toEqual({});
  });

  it('flags a disagreeing previous reading for checking', () => {
    const res = appendScannedRows([row('2026-03-14', 100, 108)], [row('2026-03-15', 106, 115)]);
    expect(res.rows[1].rhPrevious).toBe(108);
    expect(res.rows[1].flags.rhPrevious).toBe('check');
    expect(res.rows[1].rhDiff).toBe(7);
  });

  it('leaves a matching previous reading unflagged', () => {
    const res = appendScannedRows([row('2026-03-14', 100, 108)], [row('2026-03-15', 108.001, 115)]);
    expect(res.rows[1].flags.rhPrevious).toBeUndefined();
  });

  it('skips duplicates and fills empty existing rows', () => {
    const base = [row('2026-03-14', 100, 108), emptyLogRow('2026-03-15')];
    const res = appendScannedRows(base, [
      row('2026-03-14', 100, 108),
      row('2026-03-15', 108, 111),
      row('2026-03-16', 111, 113),
    ]);
    expect(res.duplicates).toBe(1);
    expect(res.added).toBe(2);
    expect(res.rows).toHaveLength(3);
    expect(res.rows[1].id).toBe(base[1].id);
    expect(res.rows[1].rhPresent).toBe(111);
    expect(res.firstAddedId).toBe(base[1].id);
  });

  it('continues missing dates across a month rollover', () => {
    const res = appendScannedRows([row('2026-03-30', 1, 2)], [row(null, 2, 3), row(null, 3, 4)]);
    expect(res.rows[1].date).toBe('2026-03-31');
    expect(res.rows[2].date).toBe('2026-04-01');
    expect(res.rows[2].flags.date).toBe('fixed');
  });

  it('keeps incoming flags and custom column values', () => {
    const incoming = row('2026-03-15', 108, 115, { c1: 'ok' });
    incoming.flags = { diesel: 'check' };
    const res = appendScannedRows([row('2026-03-14', 100, 108)], [incoming]);
    expect(res.rows[1].flags.diesel).toBe('check');
    expect(res.rows[1].extra).toEqual({ c1: 'ok' });
  });

  it('gives colliding ids a fresh id', () => {
    const base = [row('2026-03-14', 100, 108)];
    const res = appendScannedRows(base, [{ ...row('2026-03-15', 108, 110), id: base[0].id }]);
    expect(res.rows[1].id).not.toBe(base[0].id);
  });
});
