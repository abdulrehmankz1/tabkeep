import { combinePageRows } from '../lib/batchCombine';
import { emptyLogRow, LogRow } from '../lib/logSheet';

const row = (day: number, prev: number | null, present: number): LogRow => ({
  ...emptyLogRow(`2025-06-${String(day).padStart(2, '0')}`),
  rhPrevious: prev,
  rhPresent: present,
  rhDiff: prev === null ? null : present - prev,
});

const page = (from: number, to: number, firstPrev: number | null) =>
  Array.from({ length: to - from + 1 }, (_, i) => row(from + i, i === 0 ? firstPrev : (from + i - 1) * 10, (from + i) * 10));

describe('combinePageRows', () => {
  it('appends page 2 after page 1 into 20 entries in order', () => {
    const r = combinePageRows(page(1, 10, 0), page(11, 20, null));
    expect(r.rows).toHaveLength(20);
    expect(r.added).toBe(10);
    expect(r.rows.map((x) => x.date?.slice(-2))).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0')));
    expect(r.rows[10]).toMatchObject({ rhPrevious: 100, rhDiff: 10 });
    expect(r.rows[10].flags.rhPrevious).toBe('fixed');
  });

  it('sorts a retried earlier page into place and re-links the boundaries', () => {
    const r = combinePageRows(page(11, 20, null), page(1, 10, 0));
    expect(r.rows.map((x) => x.date?.slice(-2))[0]).toBe('01');
    expect(r.rows[9].date).toBe('2025-06-10');
    expect(r.rows[10]).toMatchObject({ date: '2025-06-11', rhPrevious: 100, rhDiff: 10 });
    expect(r.rows[0].rhPrevious).toBe(0);
  });

  it('flags a differing handwritten Previous instead of overwriting it', () => {
    const later = page(11, 20, 95);
    const r = combinePageRows(later, page(1, 10, 0));
    expect(r.rows[10]).toMatchObject({ rhPrevious: 95 });
    expect(r.rows[10].flags.rhPrevious).toBe('check');
  });

  it('skips duplicate dates', () => {
    const r = combinePageRows(page(1, 10, 0), page(10, 12, 90));
    expect(r.duplicates).toBe(1);
    expect(r.rows).toHaveLength(12);
  });
});
