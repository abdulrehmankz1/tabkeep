import type { MockExpense } from '../data/mockExpenses';

export interface DayTotal {
  date: string;
  total: number;
}

export interface DailyAverageBreakdown {
  average: number;
  monthTotal: number;
  daysCounted: number;
  daysInMonth: number;
  activeDays: number;
  highest: DayTotal | null;
  lowest: DayTotal | null;
  totalsByDate: Map<string, number>;
}

export const DAILY_AVERAGE_ROUTE = '/daily-average';

export function dayListRoute(iso: string): string {
  return `/expense-list?date=${iso}`;
}

export function expensesOnDate(expenses: MockExpense[], iso: string): MockExpense[] {
  return expenses.filter((e) => !e.deletedAt && e.date === iso);
}

export function spendTotalsByDate(expenses: MockExpense[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const e of expenses) {
    if (e.deletedAt) continue;
    map.set(e.date, (map.get(e.date) ?? 0) + Math.abs(e.amount));
  }
  return map;
}

export function roundToRupee(paisa: number): number {
  return Math.round(paisa / 100) * 100;
}

export function dailyAverageBreakdown(expenses: MockExpense[], todayKey: string): DailyAverageBreakdown {
  const prefix = todayKey.slice(0, 7);
  const year = Number(todayKey.slice(0, 4));
  const month = Number(todayKey.slice(5, 7));
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysCounted = Math.max(1, Math.min(daysInMonth, Number(todayKey.slice(8, 10)) || 1));
  const totalsByDate = new Map<string, number>();
  let monthTotal = 0;
  for (const e of expenses) {
    if (e.deletedAt || !e.date.startsWith(prefix)) continue;
    const amount = Math.abs(e.amount);
    monthTotal += amount;
    totalsByDate.set(e.date, (totalsByDate.get(e.date) ?? 0) + amount);
  }
  let highest: DayTotal | null = null;
  let lowest: DayTotal | null = null;
  for (const [date, total] of totalsByDate) {
    if (total <= 0) continue;
    if (!highest || total > highest.total || (total === highest.total && date < highest.date)) highest = { date, total };
    if (!lowest || total < lowest.total || (total === lowest.total && date < lowest.date)) lowest = { date, total };
  }
  return {
    average: roundToRupee(monthTotal / daysCounted),
    monthTotal,
    daysCounted,
    daysInMonth,
    activeDays: [...totalsByDate.values()].filter((v) => v > 0).length,
    highest,
    lowest,
    totalsByDate,
  };
}
