import { MockExpense } from '../data/mockExpenses';
import { applyKey, MAX_INTEGER_DIGITS, rawToPaisas } from '../lib/amountInput';
import { calculateBalance } from '../lib/balance';
import { expensesToCsv } from '../lib/csvExport';
import { emptyLogRow, computeLogTotals, parseLogNumber, withRecomputedDiffs } from '../lib/logSheet';
import { formatAmount } from '../lib/money';
import { daysForAverage, isInMonth, monthName, monthYearLabel } from '../lib/monthFilter';
import { extractAmount } from '../lib/receiptParser';
import { spendTrend } from '../lib/trend';

function typeKeys(keys: string[]): string {
  return keys.reduce((raw, k) => applyKey(raw, k), '');
}

describe('keypad input to paisas', () => {
  it('rounds float artefacts to the exact paisa', () => {
    // 0.29 * 100 === 28.999999999999996, 1.15 * 100 === 114.99999999999999
    expect(rawToPaisas('0.29')).toBe(29);
    expect(rawToPaisas('1.15')).toBe(115);
    expect(rawToPaisas('4.35')).toBe(435);
    expect(rawToPaisas('19.99')).toBe(1999);
  });

  it('every two-decimal value from 0.00 to 99.99 converts exactly', () => {
    for (let p = 0; p < 10000; p++) {
      const raw = `${Math.floor(p / 100)}.${String(p % 100).padStart(2, '0')}`;
      expect(rawToPaisas(raw)).toBe(p);
    }
  });

  it('handles trailing-dot and single-decimal values', () => {
    expect(rawToPaisas('0.')).toBe(0);
    expect(rawToPaisas('12.')).toBe(1200);
    expect(rawToPaisas('12.5')).toBe(1250);
    expect(rawToPaisas('0.05')).toBe(5);
  });

  it('collapses repeated leading zeros', () => {
    expect(typeKeys(['0', '0', '0'])).toBe('0');
    expect(typeKeys(['0', '0', '7'])).toBe('7');
    expect(typeKeys(['0', '.', '0', '5'])).toBe('0.05');
  });

  it('backspacing "0." returns to "0"', () => {
    expect(applyKey('0.', 'back')).toBe('0');
    expect(applyKey('', 'back')).toBe('');
  });

  it('caps the rupee part so paisas stay a safe integer', () => {
    const raw = typeKeys(Array(20).fill('9'));
    expect(raw).toHaveLength(MAX_INTEGER_DIGITS);
    expect(Number.isSafeInteger(rawToPaisas(raw + '.99'))).toBe(true);
    expect(applyKey(raw, '.')).toBe(raw + '.');
    expect(applyKey(raw + '.9', '9')).toBe(raw + '.99');
    expect(rawToPaisas('9999999999.99')).toBe(999999999999);
  });
});

describe('formatAmount edge cases', () => {
  it('shows single-paisa amounts with two decimals', () => {
    expect(formatAmount(5)).toBe('Rs. 0.05');
    expect(formatAmount(29)).toBe('Rs. 0.29');
    expect(formatAmount(-1)).toBe('-Rs. 0.01');
  });

  it('groups large values with the currency locale (PKR uses lakh grouping)', () => {
    expect(formatAmount(123456789)).toBe('Rs. 12,34,567.89');
    expect(formatAmount(-100000000)).toBe('-Rs. 10,00,000');
  });
});

describe('khata balance', () => {
  it('nets gave/received in paisas without float drift', () => {
    const balance = calculateBalance([
      { amount: 10, direction: 'gave' },
      { amount: 20, direction: 'gave' },
      { amount: 30, direction: 'received' },
    ]);
    expect(balance).toBe(0);
  });
});

describe('monthFilter', () => {
  afterEach(() => jest.useRealTimers());

  function at(iso: string) {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(iso));
  }

  it('treats last month correctly on the 31st (no setMonth overflow)', () => {
    at('2026-03-31T12:00:00');
    expect(isInMonth('2026-02-15', 1)).toBe(true);
    expect(isInMonth('2026-03-15', 1)).toBe(false);
    expect(monthName(1, 'en')).toBe('February');
    expect(monthYearLabel(1, 'en')).toBe('February 2026');
  });

  it('handles the 31st two months back into a 30-day month', () => {
    at('2026-07-31T12:00:00');
    expect(monthName(1, 'en')).toBe('June');
    expect(isInMonth('2026-06-30', 1)).toBe(true);
  });

  it('crosses the year boundary from January to December', () => {
    at('2027-01-15T12:00:00');
    expect(isInMonth('2027-01-01', 0)).toBe(true);
    expect(isInMonth('2026-12-31', 1)).toBe(true);
    expect(isInMonth('2027-12-31', 1)).toBe(false);
    expect(monthYearLabel(1, 'en')).toBe('December 2026');
    expect(monthYearLabel(13, 'en')).toBe('December 2025');
  });

  it('uses elapsed days for the current month and full length otherwise', () => {
    at('2026-03-31T12:00:00');
    expect(daysForAverage(0)).toBe(31);
    expect(daysForAverage(1)).toBe(28);
    at('2028-03-05T12:00:00');
    expect(daysForAverage(0)).toBe(5);
    expect(daysForAverage(1)).toBe(29); // leap February
    at('2027-01-10T12:00:00');
    expect(daysForAverage(1)).toBe(31); // December of previous year
  });
});

describe('spendTrend', () => {
  it('returns null without a previous month to compare', () => {
    expect(spendTrend(5000, 0, 'May')).toBeNull();
  });

  it('reports percentage increase and decrease', () => {
    expect(spendTrend(15000, 10000, 'May', 'en')).toEqual({ text: '↑ 50% more than May', good: false });
    expect(spendTrend(7500, 10000, 'May', 'en')).toEqual({ text: '↓ 25% less than May', good: true });
    expect(spendTrend(0, 10000, 'May', 'en')).toEqual({ text: '↓ 100% less than May', good: true });
  });
});

describe('csv amounts', () => {
  const base: MockExpense = {
    id: '1', note: 'x', time: '1:00 PM', dateGroup: 'Today', date: '2026-07-08',
    amount: -29, color: '#000', icon: 'coffee', category: 'Food',
  };

  it('writes paisas as exact two-decimal rupees', () => {
    const lines = expensesToCsv([base, { ...base, amount: -123456789 }, { ...base, amount: -5 }]).split('\n');
    expect(lines[1].endsWith(',-0.29,manual')).toBe(true);
    expect(lines[2].endsWith(',-1234567.89,manual')).toBe(true);
    expect(lines[3].endsWith(',-0.05,manual')).toBe(true);
  });
});

describe('receipt amount extraction', () => {
  it('parses grouped and decimal-comma totals into paisas', () => {
    expect(extractAmount('Grand Total 1,250.29')).toBe(125029);
    expect(extractAmount('Total 1,25,000.00')).toBe(12500000);
    expect(extractAmount('Total 84,80')).toBe(8480);
  });

  it('matches the receipt-review manual parse for typed values', () => {
    const parse = (raw: string) => Math.round(parseFloat(raw.replace(/,/g, '')) * 100);
    expect(parse('1,234.29')).toBe(123429);
    expect(parse('0.29')).toBe(29);
    expect(String(123429 / 100)).toBe('1234.29');
  });
});

describe('log sheet differences', () => {
  it('computes present - previous rounded to 2 decimals', () => {
    const row = withRecomputedDiffs({ ...emptyLogRow(), rhPresent: 1234.56, rhPrevious: 1234.5, kwhPresent: 0.3, kwhPrevious: 0.1 });
    expect(row.rhDiff).toBe(0.06);
    expect(row.kwhDiff).toBe(0.2);
  });

  it('leaves the difference empty when either reading is missing, and keeps negatives', () => {
    expect(withRecomputedDiffs({ ...emptyLogRow(), rhPresent: 10 }).rhDiff).toBeNull();
    expect(withRecomputedDiffs({ ...emptyLogRow(), rhPresent: 5, rhPrevious: 8 }).rhDiff).toBe(-3);
  });

  it('totals differences without float drift', () => {
    const rows = [0.1, 0.2, 0.3].map((d) => ({ ...emptyLogRow(), rhDiff: d }));
    expect(computeLogTotals(rows).rhRun).toBe(0.6);
  });

  it('parses grouping and decimal commas', () => {
    expect(parseLogNumber('4,460')).toBe(4460);
    expect(parseLogNumber('4,5')).toBe(4.5);
    expect(parseLogNumber('1,234.5')).toBe(1234.5);
    expect(parseLogNumber('.')).toBeUndefined();
  });
});
