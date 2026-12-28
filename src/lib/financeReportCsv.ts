import { csvRow, formatCsvAmount, neutralizeFormula } from './csvExport';
import type { FinanceReport, FinanceReportLabels } from './financeReport';

export function financeReportToCsv(report: FinanceReport, labels: FinanceReportLabels): string {
  const rows = [
    ...report.expenses.items.map((e) => ({
      ...e,
      type: 'Expense',
      group: labels.expenseCategory(e.category),
      signed: -Math.abs(e.amount),
    })),
    ...(report.people?.entries ?? []).map((e) => ({
      ...e,
      type: e.direction === 'gave' ? 'Gave' : 'Received',
      group: e.personName,
      signed: e.direction === 'gave' ? -e.amount : e.amount,
    })),
    ...(report.income?.items ?? []).map((i) => ({
      ...i,
      type: 'Income',
      group: labels.incomeCategory(i.category),
      signed: Math.abs(i.amount),
    })),
  ].map((r) =>
    csvRow([
      r.date,
      r.time,
      r.type,
      neutralizeFormula(r.group),
      neutralizeFormula(r.note ?? ''),
      formatCsvAmount(r.signed),
    ]),
  );
  return [csvRow(['Date', 'Time', 'Type', 'Category / Person', 'Note', 'Amount']), ...rows].join('\n');
}
