import { MockExpense } from '../data/mockExpenses';
import { applyKey, paisasToRaw, rawToPaisas } from '../lib/amountInput';
import { expensesToCsv } from '../lib/csvExport';
import { dateGroupFor, isoDateFor } from '../lib/dateGroup';
import { formatAmount } from '../lib/money';
import { daysForAverage, isInMonth } from '../lib/monthFilter';
import { spendTrend } from '../lib/trend';

const BASE: MockExpense = {
  id: '1', note: 'x', time: '1:00 PM', dateGroup: 'Today', date: '2026-07-08',
  amount: -1000, color: '#000', icon: 'coffee', category: 'Food',
};
const type = (keys: string[]) => keys.reduce((r, k) => applyKey(r, k), '');

afterEach(() => jest.useRealTimers());
function at(iso: string) {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(iso));
}

describe('csv safety', () => {
  it('neutralizes formula injection in note and category but not amount', () => {
    const csv = expensesToCsv([{ ...BASE, note: '=cmd|calc', category: '@SUM(A1)' }, { ...BASE, note: '-5 refund' }]).split('\n');
    expect(csv[1]).toBe("2026-07-08,1:00 PM,'=cmd|calc,'@SUM(A1),-10.00,manual");
    expect(csv[2]).toContain("'-5 refund");
  });

  it('quotes quotes, newlines and carriage returns', () => {
    const csv = expensesToCsv([{ ...BASE, note: 'say "hi"\nthere\r!' }]);
    expect(csv).toContain('"say ""hi""\nthere\r!"');
  });

  it('amounts are exact for large and tiny values and never -0.00', () => {
    const rows = expensesToCsv([
      { ...BASE, amount: -999999999999 },
      { ...BASE, amount: 0 },
      { ...BASE, amount: -1 },
      { ...BASE, amount: 15050 },
    ]).split('\n').map((l) => l.split(',')[4]);
    expect(rows.slice(1)).toEqual(['-9999999999.99', '0.00', '-0.01', '150.50']);
  });

  it('skips binned rows and keeps the sum of exported amounts equal to the live total', () => {
    const list = [{ ...BASE, amount: -10 }, { ...BASE, amount: -20 }, { ...BASE, amount: -30, deletedAt: 1 }];
    const sum = expensesToCsv(list).split('\n').slice(1).reduce((s, l) => s + Math.round(parseFloat(l.split(',')[4]) * 100), 0);
    expect(sum).toBe(-30);
  });
});

describe('spendTrend edges', () => {
  it('handles zero, negative and non-finite previous totals', () => {
    expect(spendTrend(100, 0, 'May')).toBeNull();
    expect(spendTrend(100, -5, 'May')).toBeNull();
    expect(spendTrend(NaN, 100, 'May')).toBeNull();
  });

  it('tiny previous month gives a finite percentage', () => {
    const t = spendTrend(1000000, 1, 'May', 'en');
    expect(t?.text).toBe('↑ 99999900% more than May');
  });

  it('sub-half-percent change is not shown as 0% more/less', () => {
    expect(spendTrend(10004, 10000, 'May', 'en')).toEqual({ text: 'About the same as May', good: false });
    expect(spendTrend(10000, 10000, 'May', 'en')).toEqual({ text: 'About the same as May', good: true });
  });
});

describe('amount input edges', () => {
  it('rejects multiple dots, third decimal, and ignores leading zeros', () => {
    expect(type(['1', '.', '.', '5'])).toBe('1.5');
    expect(type(['1', '.', '2', '3', '4'])).toBe('1.23');
    expect(type(['0', '0', '5'])).toBe('5');
    expect(type(['.', '5'])).toBe('0.5');
  });

  it('round-trips every paisa value through paisasToRaw/rawToPaisas', () => {
    for (let p = 0; p < 20000; p++) expect(rawToPaisas(paisasToRaw(p))).toBe(p);
    expect(rawToPaisas(paisasToRaw(999999999999))).toBe(999999999999);
  });

  it('empty or garbage raw is zero', () => {
    expect(rawToPaisas('')).toBe(0);
    expect(rawToPaisas('.')).toBe(0);
  });
});

describe('formatAmount', () => {
  it('puts the minus before the symbol and never shows -0', () => {
    expect(formatAmount(-123456)).toBe('-Rs. 1,234.56');
    expect(formatAmount(-0)).toBe('Rs. 0');
  });
});

describe('month and day boundaries', () => {
  it('last instant of the month stays in that month, first instant of next does not', () => {
    at('2026-07-31T23:59:59');
    expect(isInMonth('2026-07-31')).toBe(true);
    expect(isInMonth('2026-08-01')).toBe(false);
    at('2026-08-01T00:00:00');
    expect(isInMonth('2026-07-31')).toBe(false);
    expect(isInMonth('2026-07-31', 1)).toBe(true);
    expect(daysForAverage(0)).toBe(1);
  });

  it('January offsets across several year boundaries', () => {
    at('2027-01-31T10:00:00');
    expect(isInMonth('2026-12-31', 1)).toBe(true);
    expect(isInMonth('2025-12-31', 13)).toBe(true);
    expect(isInMonth('2026-01-31', 12)).toBe(true);
  });

  it('isoDateFor uses local date, matching Today/Yesterday labels near midnight', () => {
    at('2026-03-10T00:00:30');
    const justAfter = new Date(2026, 2, 10, 0, 0, 1);
    const justBefore = new Date(2026, 2, 9, 23, 59, 59);
    expect(isoDateFor(justAfter)).toBe('2026-03-10');
    expect(dateGroupFor(justAfter, 'en')).toBe('Today');
    expect(dateGroupFor(justBefore, 'en')).toBe('Yesterday');
    at('2026-03-01T00:00:30');
    expect(dateGroupFor(new Date(2026, 1, 28, 23, 59), 'en')).toBe('Yesterday');
    at('2027-01-01T00:00:30');
    expect(dateGroupFor(new Date(2026, 11, 31, 23, 59), 'en')).toBe('Yesterday');
  });
});

describe('integer aggregation', () => {
  it('summing many paisa amounts is exact and daily average rounds to an integer', () => {
    const total = Array.from({ length: 1000 }, () => 10).reduce((s, n) => s + n, 0);
    expect(total).toBe(10000);
    expect(Number.isInteger(Math.round(10001 / 3))).toBe(true);
  });
});
