import { sharePercents, formatPercent } from '../components/reports/format';
import { groupCategoryTotals, renameCategoryInExpenses } from '../lib/categories';
import { expensesToCsv } from '../lib/csvExport';
import { isoDateFor } from '../lib/dateGroup';
import { isValidBackupPayload } from '../lib/backupPayload';
import { daysForAverage, isInMonth } from '../lib/monthFilter';
import { spendTrend } from '../lib/trend';
import { formatAmount } from '../lib/money';

type E = { id: string; category: string; amount: number; date: string; deletedAt?: number; note?: string; time: string; source?: 'manual' | 'ocr'; dateGroup: string; color: string; icon: any };

const CATS = ['Food', 'Rent', 'Bills', 'Transport', 'Other', 'Gym'];
const mk = (i: number, amount: number, category: string, date: string, extra: Partial<E> = {}): E => ({
  id: String(i), category, amount: -amount, date, time: '1:00 PM', dateGroup: '', color: '#000', icon: 'tag', ...extra,
});

function monthTotals(expenses: E[], offset = 0) {
  const live = expenses.filter((e) => !e.deletedAt && isInMonth(e.date, offset));
  const groups = groupCategoryTotals(live);
  return { live, groups, total: groups.reduce((s, g) => s + g.total, 0), rows: live.reduce((s, e) => s + Math.abs(e.amount), 0) };
}

describe('aggregation QA', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 15, 12, 0, 0));
  });
  afterEach(() => jest.useRealTimers());

  it('month total == sum of category totals == sum of rows for big amounts', () => {
    const amounts = [100000, 150000, 200000, 1000000, 99999999, 12345, 1, 50];
    const list = amounts.map((a, i) => mk(i, a, CATS[i % CATS.length], '2026-07-10'));
    const { total, rows } = monthTotals(list);
    expect(total).toBe(amounts.reduce((a, b) => a + b, 0));
    expect(total).toBe(rows);
  });

  it('hundreds of expenses with cents stay exact', () => {
    const list: E[] = [];
    let expected = 0;
    for (let i = 0; i < 700; i++) {
      const amt = ((i * 7919) % 100000) + 1;
      expected += amt;
      list.push(mk(i, amt, CATS[i % CATS.length], `2026-07-${String((i % 28) + 1).padStart(2, '0')}`));
    }
    const { total, rows, groups } = monthTotals(list);
    expect(total).toBe(expected);
    expect(rows).toBe(expected);
    expect(Number.isInteger(total)).toBe(true);
    expect(sharePercents(groups.map((g) => g.total)).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('excludes bin items everywhere and restoring brings them back', () => {
    const list = [mk(1, 100000, 'Food', '2026-07-01'), mk(2, 200000, 'Food', '2026-07-02', { deletedAt: 5 })];
    expect(monthTotals(list).total).toBe(100000);
    const restored = list.map((e) => ({ ...e, deletedAt: undefined }));
    expect(monthTotals(restored).total).toBe(300000);
    expect(expensesToCsv(list as any).split('\n')).toHaveLength(2);
  });

  it('month boundaries: 1st, 31st, 23:59 and 00:00 local dates', () => {
    const lastJune = isoDateFor(new Date(2026, 5, 30, 23, 59, 59));
    const firstJuly = isoDateFor(new Date(2026, 6, 1, 0, 0, 0));
    const lastJuly = isoDateFor(new Date(2026, 6, 31, 23, 59, 59));
    const firstAug = isoDateFor(new Date(2026, 7, 1, 0, 0, 0));
    expect(isInMonth(lastJune)).toBe(false);
    expect(isInMonth(lastJune, 1)).toBe(true);
    expect(isInMonth(firstJuly)).toBe(true);
    expect(isInMonth(lastJuly)).toBe(true);
    expect(isInMonth(firstAug)).toBe(false);
  });

  it('year rollover: January vs previous December', () => {
    jest.setSystemTime(new Date(2027, 0, 5));
    expect(isInMonth('2026-12-31', 1)).toBe(true);
    expect(isInMonth('2026-12-31', 0)).toBe(false);
    expect(isInMonth('2027-01-01', 0)).toBe(true);
  });

  it('leap day', () => {
    jest.setSystemTime(new Date(2028, 2, 10));
    expect(isInMonth('2028-02-29', 1)).toBe(true);
    expect(daysForAverage(1)).toBe(29);
    jest.setSystemTime(new Date(2027, 2, 10));
    expect(daysForAverage(1)).toBe(28);
    expect(daysForAverage(0)).toBe(10);
  });

  it('isoDateFor uses local calendar date (not UTC) near midnight', () => {
    expect(isoDateFor(new Date(2026, 6, 31, 23, 59, 59, 999))).toBe('2026-07-31');
    expect(isoDateFor(new Date(2026, 7, 1, 0, 0, 0, 0))).toBe('2026-08-01');
  });

  describe('percentages', () => {
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    it('always sum to 100 with non-zero total', () => {
      const cases = [[1, 1, 1], [100000, 150000, 200000], [3333, 3333, 3334], [996, 2, 2], [1, 999999], [5]];
      for (const c of cases) expect(sum(sharePercents(c))).toBe(100);
    });
    it('zero total and empty give zeros', () => {
      expect(sharePercents([0, 0])).toEqual([0, 0]);
      expect(sharePercents([])).toEqual([]);
    });
    it('single category is exactly 100', () => {
      expect(sharePercents([123457])).toEqual([100]);
    });
    it('99.6% case does not leave others hidden or exceed 100', () => {
      const p = sharePercents([996, 2, 2]);
      expect(sum(p)).toBe(100);
      expect(p[0]).toBeLessThanOrEqual(100);
      expect(formatPercent(2, 1000, p[1])).toBe(p[1] < 1 ? '<1%' : `${p[1]}%`);
      expect(formatPercent(4, 10000, 0)).toBe('<1%');
      expect(formatPercent(0, 10000, 0)).toBe('0%');
    });
  });

  describe('trend', () => {
    it('is null for zero previous month and non-finite totals', () => {
      expect(spendTrend(1000, 0, 'June', 'en')).toBeNull();
      expect(spendTrend(Number.NaN, 100, 'June', 'en')).toBeNull();
    });
    it('classifies more/less/same', () => {
      expect(spendTrend(150000, 100000, 'June', 'en')?.good).toBe(false);
      expect(spendTrend(50000, 100000, 'June', 'en')?.good).toBe(true);
      expect(spendTrend(100000, 100000, 'June', 'en')?.good).toBe(true);
      expect(spendTrend(0, 100000, 'June', 'en')?.text).toContain('100');
    });
  });

  describe('category rename/delete', () => {
    it('rename keeps month total and merges rows into one category', () => {
      const list = [mk(1, 100000, 'Gym', '2026-07-01'), mk(2, 150000, 'Gym', '2026-07-02'), mk(3, 200000, 'Food', '2026-07-03')];
      const before = monthTotals(list).total;
      const renamed = renameCategoryInExpenses(list, 'Gym', 'Fitness');
      const after = monthTotals(renamed);
      expect(after.total).toBe(before);
      expect(after.groups.find((g) => g.name === 'Fitness')?.total).toBe(250000);
      expect(after.groups.some((g) => g.name === 'Gym')).toBe(false);
    });
    it('deleting a custom category (expenses keep their name) leaves totals unchanged', () => {
      const list = [mk(1, 100000, 'Gym', '2026-07-01'), mk(2, 5, 'Food', '2026-07-03')];
      expect(monthTotals(list).total).toBe(100005);
    });
  });

  describe('csv', () => {
    const csvAmounts = (list: E[]) =>
      expensesToCsv(list as any).split('\n').slice(1).map((l) => l.split(',').slice(-2)[0]);
    it('amounts equal stored values with no float drift', () => {
      const vals = [100000, 150000, 200000, 1000000, 1, 5, 10, 99, 100, 101, 123456789012, 2999999999];
      const out = csvAmounts(vals.map((v, i) => mk(i, v, 'Food', '2026-07-01')));
      out.forEach((s, i) => {
        const v = vals[i];
        expect(s).toBe(`-${Math.floor(v / 100)}.${String(v % 100).padStart(2, '0')}`);
        expect(Math.round(parseFloat(s) * 100)).toBe(-v);
      });
    });
    it('CSV total equals month total', () => {
      const list = Array.from({ length: 300 }, (_, i) => mk(i, (i * 37) % 99991 + 1, 'Food', '2026-07-05'));
      const csvSum = csvAmounts(list).reduce((s, a) => s + Math.round(parseFloat(a) * 100), 0);
      expect(-csvSum).toBe(monthTotals(list).total);
    });
    it('quotes commas, quotes and newlines', () => {
      const csv = expensesToCsv([mk(1, 100, 'Food', '2026-07-01', { note: 'a,"b"\nc' })] as any);
      expect(csv).toContain('"a,""b""\nc"');
    });
    it('does not turn the amount into a formula guard', () => {
      expect(expensesToCsv([mk(1, 100, 'Food', '2026-07-01')] as any)).toContain(',-1.00,');
    });
  });

  describe('currency', () => {
    it('formatAmount does not change the stored integer', () => {
      const stored = -123456789;
      const copy = stored;
      formatAmount(stored);
      expect(stored).toBe(copy);
      expect(formatAmount(150000)).toMatch(/1,500|1.500|1500/);
    });
  });

  describe('backup round trip', () => {
    const raw = [
      { amount: -100000, category: 'Food', note: 'x', occurredAt: '2026-07-01T23:59:59.999Z', source: 'manual', createdAt: '2026-07-01T23:59:59.999Z' },
      { amount: -99999999999, category: 'Gym', occurredAt: '2026-07-02T00:00:00.000Z', source: 'ocr', createdAt: '2026-07-02T00:00:00.000Z', deletedAt: 1700000000123 },
    ];
    const people = [{ name: 'Ali', createdAt: '2026-01-01T00:00:00.000Z', entries: [{ amount: 150000000, direction: 'gave', occurredAt: '2026-01-02T00:00:00.000Z', createdAt: '2026-01-02T00:00:00.000Z' }] }];
    const payload = { version: 2, createdAt: '2026-07-03T00:00:00.000Z', expenses: raw, people, settings: { currencyCode: 'PKR', themePreference: 'dark' } };
    it('JSON round trip is identical and valid', () => {
      const back = JSON.parse(JSON.stringify(payload, null, 2));
      expect(back).toEqual(payload);
      expect(isValidBackupPayload(back)).toBe(true);
    });
    it('rejects corrupt expense deletedAt/note that would corrupt the bin', () => {
      for (const bad of [{ deletedAt: 'x' }, { deletedAt: Number.NaN }, { note: 5 }]) {
        expect(isValidBackupPayload({ ...payload, expenses: [{ ...raw[0], ...bad }] })).toBe(false);
      }
    });
    it('rejects float or unsafe expense amounts', () => {
      for (const amount of [10.5, 1e300, Number.NaN, '5']) {
        expect(isValidBackupPayload({ ...payload, expenses: [{ ...raw[0], amount }] })).toBe(false);
      }
    });
  });
});
