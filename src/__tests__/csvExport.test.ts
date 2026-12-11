import { MockExpense } from '../data/mockExpenses';
import { expensesToCsv, expensesToCsvFileContent } from '../lib/csvExport';

const BASE: MockExpense = {
  id: '1',
  note: 'Lunch',
  time: '1:20 PM',
  dateGroup: 'Today',
  date: '2026-07-08',
  amount: -85000,
  color: '#8B5CF6',
  icon: 'coffee',
  category: 'Food',
};

describe('expensesToCsv', () => {
  it('includes a header row', () => {
    const csv = expensesToCsv([]);
    expect(csv).toBe('Date,Time,Note,Category,Amount,Source');
  });

  it('formats an expense row with amount in rupees', () => {
    const csv = expensesToCsv([BASE]);
    expect(csv).toBe('Date,Time,Note,Category,Amount,Source\n2026-07-08,1:20 PM,Lunch,Food,-850.00,manual');
  });

  it('excludes expenses that are in the bin', () => {
    const csv = expensesToCsv([{ ...BASE, deletedAt: Date.now() }]);
    expect(csv).toBe('Date,Time,Note,Category,Amount,Source');
  });

  it('quotes fields containing commas', () => {
    const csv = expensesToCsv([{ ...BASE, note: 'Coffee, tea, and snacks' }]);
    expect(csv).toContain('"Coffee, tea, and snacks"');
  });

  it('prefixes file content with a UTF-8 BOM but keeps expensesToCsv pure', () => {
    const rows = [{ ...BASE, note: 'چائے' }];
    expect(expensesToCsv(rows).charCodeAt(0)).not.toBe(0xfeff);
    const content = expensesToCsvFileContent(rows);
    expect(content.charCodeAt(0)).toBe(0xfeff);
    expect(content.slice(1)).toBe(expensesToCsv(rows));
    expect(content).toContain('چائے');
  });

  it('neutralizes formula injection in note and category', () => {
    const csv = expensesToCsv([{ ...BASE, note: '=SUM(A1)', category: '@cmd' }]);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("'@cmd");
  });

  it('formats amounts with two decimals', () => {
    expect(expensesToCsv([{ ...BASE, amount: 500 }])).toContain(',5.00,');
    expect(expensesToCsv([{ ...BASE, amount: -5 }])).toContain(',-0.05,');
  });

  it('preserves the OCR source when set', () => {
    const csv = expensesToCsv([{ ...BASE, source: 'ocr' }]);
    expect(csv).toContain(',ocr');
  });
});
