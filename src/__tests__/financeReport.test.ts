import type { MockExpense } from '../data/mockExpenses';
import type { MockPerson } from '../data/mockPeople';
import {
  buildFinanceReport,
  daysInRange,
  isReportEmpty,
  monthRange,
  presetRange,
} from '../lib/financeReport';
import { financeReportToCsv } from '../lib/financeReportCsv';
import { downloadReport } from '../lib/financeReportExport';
import { buildFinanceReportHtml } from '../lib/financeReportPdf';
import type { IncomeItem } from '../lib/incomeTotals';

const mockPick = jest.fn();
const mockWrite = jest.fn();
const mockCreateFile = jest.fn((..._args: unknown[]) => ({ write: mockWrite }));

jest.mock('expo-print', () => ({ printToFileAsync: async () => ({ uri: 'file:///x.pdf' }) }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  Directory: { pickDirectoryAsync: () => mockPick() },
  File: class {
    uri: string;
    exists = false;
    constructor(...parts: unknown[]) {
      this.uri = parts.join('/');
    }
    copy() {}
    create() {}
    write() {}
    async bytes() {
      return new Uint8Array([1]);
    }
  },
}));

const expense = (id: string, date: string, amount: number, category: string, extra = {}) =>
  ({ id, date, amount: -amount, category, note: id, time: '1:00 PM', ...extra }) as MockExpense;

const incomes = [
  { id: 'i1', date: '2026-11-01', amount: 100_000, category: 'Salary', time: '9:00 AM' },
  { id: 'i2', date: '2026-11-02', amount: 900_000, category: 'Gift', time: '9:00 AM', deletedAt: 1 },
] as IncomeItem[];

const person = (id: string, name: string, extra = {}) =>
  ({
    id,
    name,
    entries: [
      { id: `${id}a`, amount: 30_000, direction: 'gave', date: '2026-11-10', time: '1:00 PM', occurredAt: 1 },
      { id: `${id}b`, amount: 10_000, direction: 'received', date: '2026-11-30', time: '1:00 PM', occurredAt: 2 },
      { id: `${id}c`, amount: 77_700, direction: 'gave', date: '2026-12-01', time: '1:00 PM', occurredAt: 3 },
    ],
    ...extra,
  }) as MockPerson;

const source = {
  expenses: [
    expense('first', '2026-11-01', 80_000, 'Food'),
    expense('=last', '2026-11-30', 40_000, 'Bills'),
    expense('before', '2026-10-31', 5_000, 'Food'),
    expense('after', '2026-12-01', 5_000, 'Food'),
    expense('binned', '2026-11-15', 5_000, 'Food', { deletedAt: 1 }),
  ],
  people: [person('p1', '<Ali>'), person('p2', 'Gone', { deletedAt: 1 })],
  incomes,
};
const range = { from: '2026-11-01', to: '2026-11-30' };
const labels = {
  generatedOn: '1 Dec 2026',
  expenseCategory: (n: string) => n,
  incomeCategory: (n: string) => n,
};
const all = buildFinanceReport(source, range, { people: true, income: true });

describe('ranges', () => {
  it('covers full past months and the current month up to today', () => {
    expect(monthRange(1, new Date(2026, 11, 28))).toEqual(range);
    expect(monthRange(0, new Date(2026, 11, 28))).toEqual({ from: '2026-12-01', to: '2026-12-28' });
    expect(monthRange(1, new Date(2027, 0, 1))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(daysInRange(range)).toBe(30);
  });

  it('starts all time at the oldest live record', () => {
    expect(presetRange('allTime', source, new Date(2026, 11, 28)).from).toBe('2026-10-31');
  });
});

describe('buildFinanceReport', () => {
  it('includes both edge days and leaves out binned and outside records', () => {
    expect(all.expenses.items.map((e) => e.id)).toEqual(['=last', 'first']);
    expect(all.expenses.total).toBe(120_000);
    expect(all.expenses.perDay).toBe(4_000);
    expect(all.people).toMatchObject({ gave: 30_000, received: 10_000, net: -20_000 });
    expect(all.people?.rows).toHaveLength(1);
    expect(all.income?.total).toBe(100_000);
  });

  it('keeps loans out of the loss but counts them in the money change', () => {
    expect(all.net).toBe(-20_000);
    expect(all.cashChange).toBe(-40_000);
  });

  it('has only expenses by default and no loss claim without income', () => {
    const report = buildFinanceReport(source, range, { people: false, income: false });
    expect(report).toMatchObject({ people: null, income: null, net: null, cashChange: null });
  });

  it('detects an empty period', () => {
    const none = { from: '2020-01-01', to: '2020-01-31' };
    expect(isReportEmpty(buildFinanceReport(source, none, { people: true, income: true }))).toBe(true);
    expect(isReportEmpty(all)).toBe(false);
  });
});

describe('report files', () => {
  it('shows the loss, its source and escapes names', () => {
    const html = buildFinanceReportHtml(all, labels);
    expect(html).toContain('Where the loss comes from');
    expect(html).toContain('Spending was 120% of your income');
    expect(html).toContain('&lt;Ali&gt;');
    expect(html).not.toContain('<Ali>');
  });

  it('leaves out sections that were not chosen', () => {
    const html = buildFinanceReportHtml(
      buildFinanceReport(source, range, { people: false, income: false }),
      labels,
    );
    expect(html).not.toContain('<h1>People</h1>');
    expect(html).not.toContain('<h1>Income</h1>');
    expect(html).not.toContain('Loss');
  });

  it('writes signed CSV amounts and neutralizes formulas', () => {
    const csv = financeReportToCsv(all, labels).split('\n');
    expect(csv).toHaveLength(6);
    expect(csv[1]).toBe("2026-11-30,1:00 PM,Expense,Bills,'=last,-400.00");
    expect(csv).toContain('2026-11-30,1:00 PM,Received,<Ali>,,100.00');
    expect(csv).toContain('2026-11-01,9:00 AM,Income,Salary,,1000.00');
  });

  it('saves into the picked folder and treats cancel as a no-op', async () => {
    mockPick.mockResolvedValueOnce({ createFile: mockCreateFile });
    await expect(downloadReport(all, 'pdf', labels)).resolves.toBe('saved');
    expect(mockCreateFile).toHaveBeenCalledWith(
      'TabKeep-Report-2026-11-01-to-2026-11-30.pdf',
      'application/pdf',
    );
    expect(mockWrite).toHaveBeenCalled();
    mockPick.mockRejectedValueOnce(new Error('The file picker was cancelled by the user'));
    await expect(downloadReport(all, 'csv', labels)).resolves.toBe('canceled');
  });
});
