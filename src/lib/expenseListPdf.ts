import { formatPdfDate } from './pdfDate';
import { sharePercents } from '../components/reports/format';
import { groupCategoryTotals } from './categories';
import { formatAmount } from './money';
import { escapeHtml } from './personStatementPdf';
import { sharePdfFromHtml } from './shareFile';
import { lightColors as C } from '../theme/colors';

export interface ExpenseListItem {
  id?: string;
  date: string;
  category: string;
  note: string;
  amount: number;
  deletedAt?: number | null;
}

export interface ExpenseListOptions {
  periodLabel: string;
  generatedOn: string;
  title?: string;
  categoryLabel?: (name: string) => string;
  formatter?: (paisas: number) => string;
}

export const MAX_PDF_ROWS = 5000;

export function activeExpenses<T extends { deletedAt?: number | null }>(
  expenses: readonly T[],
): T[] {
  return expenses.filter((e) => !e.deletedAt);
}

export function sumSpent(expenses: readonly { amount: number }[]): number {
  return expenses.reduce((sum, e) => sum + Math.abs(e.amount), 0);
}

export interface CategoryShare {
  name: string;
  total: number;
  percent: number;
}

export function categoryShares(
  expenses: readonly { category: string; amount: number }[],
): CategoryShare[] {
  const groups = groupCategoryTotals(expenses);
  const percents = sharePercents(groups.map((g) => g.total));
  return groups.map((g, i) => ({ ...g, percent: percents[i] }));
}

export const PDF_STYLES = `
@page { size: A4 portrait; margin: 18mm 16mm 20mm 16mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: ${C.textPrimary}; font-size: 12px; line-height: 1.45; }
.header { display: table; width: 100%; border-bottom: 1px solid ${C.border}; padding-bottom: 10px; margin-bottom: 18px; }
.header .brand, .header .meta { display: table-cell; vertical-align: bottom; }
.brand-name { font-size: 22px; font-weight: 700; color: ${C.textPrimary}; letter-spacing: -0.3px; }
.doc-title { font-size: 12px; font-weight: 500; color: ${C.textSecondary}; margin-top: 2px; }
.meta { text-align: right; color: ${C.textSecondary}; font-size: 12px; }
.meta strong { color: ${C.textPrimary}; }
.summary { width: 100%; border: 1px solid ${C.borderSoft}; border-radius: 16px; border-collapse: separate; border-spacing: 0; margin-bottom: 18px; background: ${C.bgPrimary}; }
.summary td { padding: 12px 14px; width: 50%; vertical-align: top; border-right: 1px solid ${C.borderSoft}; }
.summary td:last-child { border-right: none; }
.label { font-size: 12px; font-weight: 500; color: ${C.textSecondary}; }
.value { font-size: 20px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
h2 { font-size: 14px; font-weight: 600; color: ${C.textPrimary}; margin: 0 0 6px 0; }
table.ledger { width: 100%; border-collapse: collapse; table-layout: fixed; }
table.ledger thead { display: table-header-group; }
table.ledger tr { page-break-inside: avoid; break-inside: avoid; }
table.ledger th { background: ${C.bgPrimary}; color: ${C.textSecondary}; font-size: 12px; font-weight: 600; padding: 8px; text-align: left; border-bottom: 1px solid ${C.border}; }
table.ledger td { padding: 7px 8px; border-bottom: 1px solid ${C.borderSoft}; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
.cats { margin-bottom: 20px; }
.num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
.col-date { width: 16%; }
.col-cat { width: 22%; }
.col-amt { width: 20%; }
.col-pct { width: 14%; }
.empty { text-align: center; color: ${C.textSecondary}; padding: 28px 8px !important; }
.notice { margin-top: 10px; color: ${C.textSecondary}; font-size: 12px; }
.footer { margin-top: 22px; padding-top: 8px; border-top: 1px solid ${C.borderSoft}; color: ${C.textTertiary}; font-size: 12px; text-align: center; page-break-inside: avoid; }
`;

export function buildExpenseListHtml(
  expenses: readonly ExpenseListItem[],
  opts: ExpenseListOptions,
): string {
  const fmt = opts.formatter ?? formatAmount;
  const labelOf = opts.categoryLabel ?? ((n: string) => n);
  const live = activeExpenses(expenses);
  const sorted = live
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || a.i - b.i)
    .map(({ e }) => e);
  const total = sumSpent(live);
  const shares = categoryShares(live);
  const shown = sorted.slice(0, MAX_PDF_ROWS);
  const hidden = sorted.length - shown.length;

  const catRows = shares
    .map(
      (c) =>
        `<tr><td dir="auto">${escapeHtml(labelOf(c.name))}</td><td class="num">${escapeHtml(fmt(c.total))}</td><td class="num">${c.percent}%</td></tr>`,
    )
    .join('');
  const rows = shown
    .map(
      (e) =>
        `<tr><td>${escapeHtml(formatPdfDate(e.date))}</td><td dir="auto">${escapeHtml(labelOf(e.category))}</td><td dir="auto">${e.note && e.note.trim() ? escapeHtml(e.note.trim()) : '&mdash;'}</td><td class="num">${escapeHtml(fmt(Math.abs(e.amount)))}</td></tr>`,
    )
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${PDF_STYLES}</style></head><body>
<div class="header"><div class="brand"><div class="brand-name">TabKeep</div><div class="doc-title">${escapeHtml(opts.title ?? 'Expense statement')}</div></div>
<div class="meta"><div><strong>${escapeHtml(opts.periodLabel)}</strong></div><div>Generated ${escapeHtml(opts.generatedOn)}</div></div></div>
<table class="summary"><tr><td><div class="label">Total spent</div><div class="value">${escapeHtml(fmt(total))}</div></td><td><div class="label">Entries</div><div class="value">${live.length}</div></td></tr></table>
${
  shares.length
    ? `<div class="cats"><h2>Category breakdown</h2><table class="ledger"><thead><tr><th>Category</th><th class="num col-amt">Amount</th><th class="num col-pct">Share</th></tr></thead><tbody>${catRows}</tbody></table></div>`
    : ''
}
<h2>Expenses</h2>
<table class="ledger"><thead><tr><th class="col-date">Date</th><th class="col-cat">Category</th><th>Note</th><th class="num col-amt">Amount</th></tr></thead><tbody>${
    rows || '<tr><td class="empty" colspan="4">No expenses</td></tr>'
  }</tbody></table>
${hidden > 0 ? `<div class="notice">Latest ${shown.length} of ${live.length} entries shown. Totals count every entry.</div>` : ''}
<div class="footer">Generated by TabKeep</div>
</body></html>`;
}

export async function shareExpenseListPdf(
  expenses: readonly ExpenseListItem[],
  opts: ExpenseListOptions,
  dialogTitle: string,
): Promise<void> {
  const html = buildExpenseListHtml(expenses, opts);
  await sharePdfFromHtml(html, opts.periodLabel, dialogTitle);
}
