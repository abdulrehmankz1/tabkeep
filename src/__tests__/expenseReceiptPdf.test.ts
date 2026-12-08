import { buildExpenseReceiptHtml } from '../lib/expenseReceiptPdf';
import type { MockExpense } from '../data/mockExpenses';

jest.mock('../lib/shareFile', () => ({ sharePdfFromHtml: jest.fn() }));
jest.mock('../lib/money', () => ({ formatAmount: (p: number) => `Rs ${(p / 100).toFixed(0)}` }));

const base: MockExpense = {
  id: '1',
  note: 'Lunch',
  time: '1:30 PM',
  dateGroup: 'Today',
  date: '2026-01-05',
  amount: -125000,
  color: '#000',
  icon: 'image' as MockExpense['icon'],
  category: 'food',
};

const opts = { generatedOn: '05 Jan 2026', categoryLabel: 'Food', dateLabel: 'Today', sourceLabel: 'Manual' };

describe('buildExpenseReceiptHtml', () => {
  it('shows the positive spent amount', () => {
    const html = buildExpenseReceiptHtml(base, opts);
    expect(html).toContain('Rs 1250');
    expect(html).not.toContain('-Rs');
  });

  it('escapes user text', () => {
    const html = buildExpenseReceiptHtml({ ...base, note: '<script>alert("x")</script> & co' }, { ...opts, categoryLabel: '<b>Cat</b>' });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp; co');
    expect(html).toContain('&lt;b&gt;Cat&lt;/b&gt;');
  });

  it('renders a dash for an empty note', () => {
    const html = buildExpenseReceiptHtml({ ...base, note: '   ' }, opts);
    expect(html).toContain('class="note empty"');
    expect(html).toContain('&mdash;');
  });

  it('includes details', () => {
    const html = buildExpenseReceiptHtml(base, opts);
    expect(html).toContain('1:30 PM');
    expect(html).toContain('Manual');
    expect(html).toContain('TabKeep');
  });
});
