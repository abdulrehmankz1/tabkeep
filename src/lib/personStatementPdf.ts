import { MockPerson, PersonEntry } from '../data/mockPeople';
import { calculateBalance } from './balance';
import { formatAmount } from './money';
import { formatPdfDate } from './pdfDate';
import { createPdfFile, safeFileName, shareFile } from './shareFile';
import { lightColors as C } from '../theme/colors';

export const MAX_STATEMENT_ROWS = 5000;

export interface StatementOptions {
  generatedOn: string;
  currencyLabelFormatter?: (paisas: number) => string;
  ownerName?: string;
  message?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type MaybeDeleted = PersonEntry & { deletedAt?: number | null };

function activeEntriesOldestFirst(person: MockPerson): PersonEntry[] {
  return person.entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => !(entry as MaybeDeleted).deletedAt)
    .sort((a, b) => a.entry.occurredAt - b.entry.occurredAt || a.index - b.index)
    .map(({ entry }) => entry);
}

const STYLES = `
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
.person { margin-bottom: 16px; }
.person-name { font-size: 20px; font-weight: 700; word-wrap: break-word; overflow-wrap: anywhere; }
.person-sub { color: ${C.textSecondary}; font-size: 12px; margin-top: 2px; }
.summary { width: 100%; border: 1px solid ${C.borderSoft}; border-radius: 16px; border-collapse: separate; border-spacing: 0; margin-bottom: 20px; background: ${C.bgPrimary}; }
.summary td { padding: 12px 14px; width: 33.33%; vertical-align: top; border-right: 1px solid ${C.borderSoft}; }
.summary td:last-child { border-right: none; }
.label { font-size: 12px; font-weight: 500; color: ${C.textSecondary}; }
.value { font-size: 18px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
.positive { color: ${C.moneyIn}; }
.negative { color: ${C.moneyOut}; }
.settled { color: ${C.textPrimary}; }
.balance-line { margin-top: 2px; font-size: 12px; font-weight: 600; }
table.ledger { width: 100%; border-collapse: collapse; table-layout: fixed; }
table.ledger thead { display: table-header-group; }
table.ledger tfoot { display: table-footer-group; }
table.ledger tr { page-break-inside: avoid; break-inside: avoid; }
table.ledger th { background: ${C.bgPrimary}; color: ${C.textSecondary}; font-size: 12px; font-weight: 600; padding: 8px 6px; text-align: left; border-bottom: 1px solid ${C.border}; }
table.ledger td { padding: 7px 6px; border-bottom: 1px solid ${C.borderSoft}; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
.num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
.gave { color: ${C.moneyOut}; }
.received { color: ${C.moneyIn}; }
.col-date { width: 13%; }
.col-time { width: 11%; }
.col-details { width: 21%; }
.col-gave, .col-received, .col-balance { width: 18.33%; }
.empty { text-align: center; color: ${C.textSecondary}; padding: 28px 8px !important; }
.footer { margin-top: 22px; padding-top: 8px; border-top: 1px solid ${C.borderSoft}; color: ${C.textTertiary}; font-size: 12px; text-align: center; page-break-inside: avoid; }
.message { border: 1px solid ${C.border}; border-radius: 12px; padding: 12px 14px; margin-bottom: 16px; }
.notice { margin-top: 10px; color: ${C.textSecondary}; font-size: 12px; }
`;

function balanceClass(balance: number): string {
  if (balance > 0) return 'positive';
  if (balance < 0) return 'negative';
  return 'settled';
}

export function buildStatementHtml(person: MockPerson, opts: StatementOptions): string {
  const fmt = opts.currencyLabelFormatter ?? formatAmount;
  const entries = activeEntriesOldestFirst(person);

  let totalGave = 0;
  let totalReceived = 0;
  let running = 0;

  const allRows = entries.map((entry) => {
    if (entry.direction === 'gave') {
      totalGave += entry.amount;
      running += entry.amount;
    } else {
      totalReceived += entry.amount;
      running -= entry.amount;
    }
    const gave = entry.direction === 'gave' ? fmt(entry.amount) : '';
    const received = entry.direction === 'received' ? fmt(entry.amount) : '';
    const note = entry.note && entry.note.trim() ? escapeHtml(entry.note.trim()) : '&mdash;';
    return `<tr>
<td>${escapeHtml(formatPdfDate(entry.date))}</td>
<td>${escapeHtml(entry.time)}</td>
<td dir="auto">${note}</td>
<td class="num gave">${gave}</td>
<td class="num received">${received}</td>
<td class="num ${balanceClass(running)}">${fmt(running)}</td>
</tr>`;
  });

  const rows = allRows.slice(-MAX_STATEMENT_ROWS);
  const hidden = allRows.length - rows.length;
  const net = calculateBalance(entries);
  let netLine: string;
  if (net > 0) netLine = `${person.name} has to pay ${fmt(net)}`;
  else if (net < 0) netLine = `${person.name} will receive ${fmt(Math.abs(net))}`;
  else netLine = 'Settled';

  const body =
    rows.length > 0
      ? rows.join('\n')
      : `<tr><td colspan="6" class="empty">No entries yet</td></tr>`;
  const phone = person.phone && person.phone.trim() ? escapeHtml(person.phone.trim()) : '';
  const name = escapeHtml(person.name);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>TabKeep account statement</title>
<style>${STYLES}</style>
</head>
<body>
<div class="header">
<div class="brand">
<div class="brand-name">TabKeep</div>
<div class="doc-title">Account statement</div>
</div>
<div class="meta">Generated on <strong>${escapeHtml(opts.generatedOn)}</strong></div>
</div>
<div class="person">
<div class="person-name" dir="auto">${name}</div>
<div class="person-sub">${phone ? `Phone: ${phone}` : 'Phone: &mdash;'}</div>
${opts.ownerName ? `<div class="person-sub" dir="auto">Account with ${escapeHtml(opts.ownerName)}</div>` : ''}
</div>
${opts.message ? `<div class="message" dir="auto">${escapeHtml(opts.message)}</div>` : ''}
<table class="summary">
<tr>
<td><div class="label" dir="auto">Given to ${name}</div><div class="value gave">${fmt(totalGave)}</div></td>
<td><div class="label" dir="auto">Received from ${name}</div><div class="value received">${fmt(totalReceived)}</div></td>
<td><div class="label">Net balance</div><div class="value ${balanceClass(net)}">${fmt(net)}</div><div class="balance-line ${balanceClass(net)}">${escapeHtml(netLine)}</div></td>
</tr>
</table>
<table class="ledger">
<thead>
<tr>
<th class="col-date">Date</th>
<th class="col-time">Time</th>
<th class="col-details">Details</th>
<th class="col-gave num">Gave</th>
<th class="col-received num">Received</th>
<th class="col-balance num">Balance</th>
</tr>
</thead>
<tbody>
${body}
</tbody>
</table>
${hidden > 0 ? `<div class="notice">Latest ${rows.length} of ${allRows.length} entries shown. Totals and balances count every entry.</div>` : ''}
<div class="footer">Generated by TabKeep</div>
</body>
</html>`;
}

type StatementExtras = Pick<StatementOptions, 'ownerName' | 'message'>;

export async function createPersonStatementPdf(
  person: MockPerson,
  extras: StatementExtras = {},
): Promise<string> {
  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const html = buildStatementHtml(person, { generatedOn, ...extras });
  return createPdfFile(html, `TabKeep-${safeFileName(`${person.name}-statement`)}.pdf`);
}

export async function sharePersonStatementPdf(
  person: MockPerson,
  extras: StatementExtras = {},
): Promise<void> {
  const uri = await createPersonStatementPdf(person, extras);
  await shareFile(uri, 'application/pdf', 'com.adobe.pdf', `Statement for ${person.name}`);
}
