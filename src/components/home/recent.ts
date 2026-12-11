import type { MockExpense } from '../../data/mockExpenses';
import { type Language, translate } from '../../i18n';
import { dateFromIso, dateGroupFor } from '../../lib/dateGroup';

export interface RecentDay {
  date: string;
  total: number;
  items: MockExpense[];
}

export function newestFirst(a: MockExpense, b: MockExpense): number {
  return b.date.localeCompare(a.date) || (b.occurredAt ?? 0) - (a.occurredAt ?? 0);
}

export function groupRecentByDay(expenses: MockExpense[], limit = 5): RecentDay[] {
  const live = expenses.filter((e) => !e.deletedAt);
  const dayTotals = new Map<string, number>();
  for (const e of live) dayTotals.set(e.date, (dayTotals.get(e.date) ?? 0) + Math.abs(e.amount));
  const days: RecentDay[] = [];
  for (const e of [...live].sort(newestFirst).slice(0, limit)) {
    const last = days[days.length - 1];
    if (last && last.date === e.date) last.items.push(e);
    else days.push({ date: e.date, total: dayTotals.get(e.date) ?? 0, items: [e] });
  }
  return days;
}

export function spendSummary(expenses: MockExpense[], todayKey: string, inMonth: (date: string) => boolean) {
  let month = 0;
  let today = 0;
  let count = 0;
  for (const e of expenses) {
    if (e.deletedAt) continue;
    const amount = Math.abs(e.amount);
    if (inMonth(e.date)) {
      month += amount;
      count += 1;
    }
    if (e.date === todayKey) today += amount;
  }
  return { month, today, count };
}

export function dayHeading(iso: string, language: Language, now = new Date()): string {
  const date = dateFromIso(iso);
  if (!date) return iso;
  const label = dateGroupFor(date, language);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const relative = date.toDateString() === now.toDateString() || date.toDateString() === yesterday.toDateString();
  if (relative) return label;
  const withYear = date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`;
  return `${translate(language, `dates.weekdayShort.${date.getDay()}`)} ${withYear}`;
}
