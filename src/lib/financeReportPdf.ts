import { formatPercent } from '../components/reports/format';
import { MAX_PDF_ROWS, PDF_STYLES } from './expenseListPdf';
import { rangeLabel, type FinanceReport, type FinanceReportLabels } from './financeReport';
import { formatAmount } from './money';
import { formatPdfDate } from './pdfDate';
import { escapeHtml } from './personStatementPdf';
import { lightColors as C } from '../theme/colors';

const TOP_CATEGORIES = 3;

const STYLES = `${PDF_STYLES}
.section { margin-top: 26px; }
h1 { font-size: 17px; font-weight: 700; margin: 0 0 10px 0; padding-bottom: 6px; border-bottom: 2px solid ${C.textPrimary}; page-break-after: avoid; }
h2 { page-break-after: avoid; }
.block { margin-bottom: 18px; }
.in { color: ${C.moneyIn}; }
.out { color: ${C.moneyOut}; }
.summary.cols3 td { width: 33.33%; }
.verdict { border: 1px solid ${C.border}; border-radius: 16px; padding: 14px; margin-bottom: 18px; page-break-inside: avoid; }
.verdict .value { font-size: 24px; }
.verdict p { margin: 6px 0 0 0; color: ${C.textSecondary}; }
tr.total td { font-weight: 700; border-top: 1px solid ${C.border}; }
`;

type Cell = { html: string; className?: string };

const text = (value: string): Cell => ({ html: escapeHtml(value) });
const note = (value?: string): Cell => ({ html: value?.trim() ? escapeHtml(value.trim()) : '&mdash;' });
const num = (value: string, className = ''): Cell => ({
  html: escapeHtml(value),
  className: `num ${className}`.trim(),
});

function row(cells: Cell[], className = ''): string {
  const tds = cells
    .map((c) => `<td${c.className ? ` class="${c.className}"` : ' dir="auto"'}>${c.html}</td>`)
    .join('');
  return `<tr${className ? ` class="${className}"` : ''}>${tds}</tr>`;
}

function table(title: string, heads: [string, string?][], rows: string[], emptyText: string): string {
  const shown = rows.slice(0, MAX_PDF_ROWS);
  const head = heads
    .map(([label, className]) => `<th${className ? ` class="${className}"` : ''}>${label}</th>`)
    .join('');
  const body =
    shown.join('') || `<tr><td class="empty" colspan="${heads.length}">${emptyText}</td></tr>`;
  const notice =
    rows.length > shown.length
      ? `<div class="notice">Latest ${shown.length} of ${rows.length} entries shown. Totals count every entry.</div>`
      : '';
  return `<div class="block"><h2>${title}</h2><table class="ledger"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${notice}</div>`;
}

function summary(cells: { label: string; value: string; className?: string }[]): string {
  const tds = cells
    .map(
      (c) =>
        `<td><div class="label">${c.label}</div><div class="value ${c.className ?? ''}">${escapeHtml(c.value)}</div></td>`,
    )
    .join('');
  return `<table class="summary${cells.length === 3 ? ' cols3' : ''}"><tr>${tds}</tr></table>`;
}

function signed(amount: number): string {
  return amount > 0 ? `+${formatAmount(amount)}` : formatAmount(amount);
}

const tone = (amount: number) => (amount > 0 ? 'in' : amount < 0 ? 'out' : '');

function expensesSection({ expenses }: FinanceReport, labels: FinanceReportLabels): string {
  const categories = expenses.categories.map((c) =>
    row([
      text(labels.expenseCategory(c.name)),
      num(formatAmount(c.total)),
      num(formatPercent(c.total, expenses.total, c.percent)),
    ]),
  );
  const items = expenses.items.map((e) =>
    row([
      text(formatPdfDate(e.date)),
      text(labels.expenseCategory(e.category)),
      note(e.note),
      num(formatAmount(Math.abs(e.amount))),
    ]),
  );
  const biggest = expenses.biggest ? Math.abs(expenses.biggest.amount) : 0;
  return `<div class="section"><h1>Expenses</h1>
${summary([
  { label: `Total spent (${expenses.items.length} entries)`, value: formatAmount(expenses.total) },
  { label: 'Average per day', value: formatAmount(expenses.perDay) },
  { label: 'Biggest expense', value: formatAmount(biggest) },
])}
${
  categories.length
    ? table(
        'By category',
        [['Category'], ['Amount', 'num col-amt'], ['Share', 'num col-pct']],
        categories,
        '',
      )
    : ''
}
${table(
  'All expenses',
  [['Date', 'col-date'], ['Category', 'col-cat'], ['Note'], ['Amount', 'num col-amt']],
  items,
  'No expenses in this period',
)}</div>`;
}

function peopleSection(people: NonNullable<FinanceReport['people']>): string {
  const rows = people.rows.map((p) =>
    row([
      text(p.name),
      num(formatAmount(p.gave), 'out'),
      num(formatAmount(p.received), 'in'),
      num(signed(p.net), tone(p.net)),
    ]),
  );
  const entries = people.entries.map((e) =>
    row([
      text(formatPdfDate(e.date)),
      text(e.personName),
      note(e.note),
      num(e.direction === 'gave' ? formatAmount(e.amount) : '', 'out'),
      num(e.direction === 'received' ? formatAmount(e.amount) : '', 'in'),
    ]),
  );
  return `<div class="section"><h1>People</h1>
${summary([
  { label: 'You gave', value: formatAmount(people.gave), className: 'out' },
  { label: 'You received', value: formatAmount(people.received), className: 'in' },
  { label: 'Difference', value: signed(people.net), className: tone(people.net) },
])}
${table(
  'By person',
  [['Person'], ['Gave', 'num col-amt'], ['Received', 'num col-amt'], ['Difference', 'num col-amt']],
  rows,
  'No entries with people in this period',
)}
${
  entries.length
    ? table(
        'All entries',
        [
          ['Date', 'col-date'],
          ['Person', 'col-cat'],
          ['Note'],
          ['Gave', 'num col-amt'],
          ['Received', 'num col-amt'],
        ],
        entries,
        '',
      )
    : ''
}</div>`;
}

function incomeSection(
  income: NonNullable<FinanceReport['income']>,
  labels: FinanceReportLabels,
): string {
  const categories = income.categories.map((c) =>
    row([text(labels.incomeCategory(c.name)), num(formatAmount(c.total))]),
  );
  const items = income.items.map((i) =>
    row([
      text(formatPdfDate(i.date)),
      text(labels.incomeCategory(i.category)),
      note(i.note),
      num(formatAmount(Math.abs(i.amount)), 'in'),
    ]),
  );
  return `<div class="section"><h1>Income</h1>
${summary([
  { label: 'Total income', value: formatAmount(income.total), className: 'in' },
  { label: 'Entries', value: String(income.items.length) },
])}
${categories.length ? table('By source', [['Source'], ['Amount', 'num col-amt']], categories, '') : ''}
${table(
  'All income',
  [['Date', 'col-date'], ['Source', 'col-cat'], ['Note'], ['Amount', 'num col-amt']],
  items,
  'No income in this period',
)}</div>`;
}

export function verdictFor(report: FinanceReport): { title: string; detail: string } | null {
  if (report.net === null || !report.income) return null;
  const income = report.income.total;
  const spent = report.expenses.total;
  if (income === 0 && spent === 0) return { title: 'Break even', detail: 'No income or spending in this period.' };
  if (income === 0) {
    return {
      title: 'Loss',
      detail: 'No income was recorded in this period, so all spending counts as a loss.',
    };
  }
  const used = formatPercent(spent, income, Math.round((spent / income) * 100));
  if (report.net < 0) {
    return {
      title: 'Loss',
      detail: `You spent ${formatAmount(-report.net)} more than you earned. Spending was ${used} of your income.`,
    };
  }
  if (report.net === 0) return { title: 'Break even', detail: 'You spent exactly what you earned.' };
  return {
    title: 'Saved',
    detail: `You used ${used} of your income and kept ${formatAmount(report.net)}.`,
  };
}

function overallSection(report: FinanceReport, labels: FinanceReportLabels): string {
  const { expenses, people, income, net, cashChange } = report;
  const verdict = verdictFor(report);
  const lines: string[] = [];
  if (income) lines.push(row([text('Income'), num(signed(income.total), 'in')]));
  lines.push(row([text('Expenses'), num(formatAmount(-expenses.total), 'out')]));
  if (net !== null) {
    lines.push(
      row([text(net < 0 ? 'Loss' : 'Savings'), num(signed(net), tone(net))], 'total'),
    );
  }
  if (people) {
    lines.push(row([text('Received from people'), num(signed(people.received), 'in')]));
    lines.push(row([text('Given to people'), num(formatAmount(-people.gave), 'out')]));
  }
  if (cashChange !== null) {
    lines.push(
      row([text('Total change in your money'), num(signed(cashChange), tone(cashChange))], 'total'),
    );
  }

  const base = income && income.total > 0 ? income.total : expenses.total;
  const baseLabel = income && income.total > 0 ? 'Of income' : 'Of spending';
  const top = expenses.categories
    .slice(0, TOP_CATEGORIES)
    .map((c) =>
      row([
        text(labels.expenseCategory(c.name)),
        num(formatAmount(c.total)),
        num(formatPercent(c.total, base, Math.round((c.total / base) * 100))),
      ]),
    );
  const topTitle = net !== null && net < 0 ? 'Where the loss comes from' : 'Where the money went';

  return `<div class="section"><h1>Overall</h1>
${
  verdict && net !== null
    ? `<div class="verdict"><div class="label">${verdict.title}</div><div class="value ${tone(net)}">${escapeHtml(signed(net))}</div><p>${escapeHtml(verdict.detail)}</p></div>`
    : ''
}
${table('Summary', [['Item'], ['Amount', 'num col-amt']], lines, '')}
${people ? '<div class="notice block">Money given to or received from people is not counted as spending or income.</div>' : ''}
${
  top.length
    ? table(topTitle, [['Category'], ['Spent', 'num col-amt'], [baseLabel, 'num col-amt']], top, '')
    : ''
}</div>`;
}

export function buildFinanceReportHtml(report: FinanceReport, labels: FinanceReportLabels): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${STYLES}</style></head><body>
<div class="header"><div class="brand"><div class="brand-name">TabKeep</div><div class="doc-title">Money report</div></div>
<div class="meta"><div><strong>${escapeHtml(rangeLabel(report.range))}</strong></div><div>Generated ${escapeHtml(labels.generatedOn)}</div></div></div>
${expensesSection(report, labels)}
${report.people ? peopleSection(report.people) : ''}
${report.income ? incomeSection(report.income, labels) : ''}
${overallSection(report, labels)}
<div class="footer">Generated by TabKeep</div>
</body></html>`;
}
