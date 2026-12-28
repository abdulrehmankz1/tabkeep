import type { MockExpense } from '../data/mockExpenses';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { dateFromIso, isoDateFor } from './dateGroup';
import { activeExpenses, categoryShares, sumSpent, type CategoryShare } from './expenseListPdf';
import { incomeByCategory, liveIncomes, totalIncome, type IncomeItem } from './incomeTotals';
import { formatPdfDate } from './pdfDate';

export interface ReportRange {
  from: string;
  to: string;
}

export type RangePreset = 'thisMonth' | 'lastMonth' | 'last3Months' | 'allTime';

export interface ReportSource {
  expenses: readonly MockExpense[];
  people: readonly MockPerson[];
  incomes: readonly IncomeItem[];
}

export interface ReportSections {
  people: boolean;
  income: boolean;
}

export interface PersonSummary {
  id: string;
  name: string;
  gave: number;
  received: number;
  net: number;
}

export interface PeopleEntryRow extends PersonEntry {
  personName: string;
}

export interface FinanceReport {
  range: ReportRange;
  expenses: {
    items: MockExpense[];
    total: number;
    perDay: number;
    biggest: MockExpense | null;
    categories: CategoryShare[];
  };
  people: {
    rows: PersonSummary[];
    entries: PeopleEntryRow[];
    gave: number;
    received: number;
    net: number;
  } | null;
  income: {
    items: IncomeItem[];
    total: number;
    categories: { name: string; total: number }[];
  } | null;
  net: number | null;
  cashChange: number | null;
}

export interface FinanceReportLabels {
  generatedOn: string;
  expenseCategory: (name: string) => string;
  incomeCategory: (name: string) => string;
}

function monthStart(monthsAgo: number, now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
}

export function monthRange(monthsAgo: number, now: Date = new Date()): ReportRange {
  const from = isoDateFor(monthStart(monthsAgo, now));
  if (monthsAgo <= 0) return { from, to: isoDateFor(now) };
  return { from, to: isoDateFor(new Date(now.getFullYear(), now.getMonth() - monthsAgo + 1, 0)) };
}

export function presetRange(
  preset: RangePreset,
  source: ReportSource,
  now: Date = new Date(),
): ReportRange {
  const today = isoDateFor(now);
  switch (preset) {
    case 'thisMonth':
      return monthRange(0, now);
    case 'lastMonth':
      return monthRange(1, now);
    case 'last3Months':
      return { from: isoDateFor(monthStart(2, now)), to: today };
    case 'allTime': {
      let from = today;
      const consider = (date: string) => {
        if (date < from) from = date;
      };
      activeExpenses(source.expenses).forEach((e) => consider(e.date));
      liveIncomes(source.incomes).forEach((i) => consider(i.date));
      source.people
        .filter((p) => !p.deletedAt)
        .forEach((p) => p.entries.forEach((e) => consider(e.date)));
      return { from, to: today };
    }
  }
}

export function daysInRange({ from, to }: ReportRange): number {
  const start = dateFromIso(from);
  const end = dateFromIso(to);
  if (!start || !end) return 1;
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
}

export function rangeLabel({ from, to }: ReportRange): string {
  return from === to ? formatPdfDate(from) : `${formatPdfDate(from)} to ${formatPdfDate(to)}`;
}

function newestFirst<T extends { date: string; occurredAt?: number }>(items: readonly T[]): T[] {
  return [...items].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.occurredAt ?? 0) - (a.occurredAt ?? 0),
  );
}

export function buildFinanceReport(
  source: ReportSource,
  range: ReportRange,
  sections: ReportSections,
): FinanceReport {
  const inRange = (item: { date: string }) => item.date >= range.from && item.date <= range.to;

  const items = newestFirst(activeExpenses(source.expenses).filter(inRange));
  const total = sumSpent(items);
  const biggest = items.reduce<MockExpense | null>(
    (max, e) => (!max || Math.abs(e.amount) > Math.abs(max.amount) ? e : max),
    null,
  );

  let people: FinanceReport['people'] = null;
  if (sections.people) {
    const rows: PersonSummary[] = [];
    const entries: PeopleEntryRow[] = [];
    for (const person of source.people) {
      if (person.deletedAt) continue;
      const own = person.entries.filter(inRange);
      if (own.length === 0) continue;
      let gave = 0;
      let received = 0;
      for (const entry of own) {
        if (entry.direction === 'gave') gave += entry.amount;
        else received += entry.amount;
        entries.push({ ...entry, personName: person.name });
      }
      rows.push({ id: person.id, name: person.name, gave, received, net: received - gave });
    }
    rows.sort((a, b) => b.gave + b.received - (a.gave + a.received) || a.name.localeCompare(b.name));
    const gave = rows.reduce((sum, r) => sum + r.gave, 0);
    const received = rows.reduce((sum, r) => sum + r.received, 0);
    people = { rows, entries: newestFirst(entries), gave, received, net: received - gave };
  }

  let income: FinanceReport['income'] = null;
  if (sections.income) {
    const incomes = newestFirst(liveIncomes(source.incomes).filter(inRange));
    income = {
      items: incomes,
      total: totalIncome(incomes),
      categories: incomeByCategory(incomes),
    };
  }

  const net = income ? income.total - total : null;
  return {
    range,
    expenses: {
      items,
      total,
      perDay: Math.round(total / daysInRange(range)),
      biggest,
      categories: categoryShares(items),
    },
    people,
    income,
    net,
    cashChange: net !== null && people ? net + people.net : null,
  };
}

export function isReportEmpty(report: FinanceReport): boolean {
  return (
    report.expenses.items.length === 0 &&
    !report.people?.entries.length &&
    !report.income?.items.length
  );
}
