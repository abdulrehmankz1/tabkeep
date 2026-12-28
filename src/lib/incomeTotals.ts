export type IncomeSource = 'manual' | 'ocr';

export interface IncomeItem {
  id: string;
  accountId: string;
  amount: number;
  category: string;
  note?: string;
  date: string;
  time: string;
  occurredAt: number;
  source: IncomeSource;
  createdAt: number;
  deletedAt?: number;
}

export function monthKeyFor(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function liveIncomes<T extends { deletedAt?: number }>(items: readonly T[]): T[] {
  return items.filter((i) => !i.deletedAt);
}

export function totalIncome(items: readonly IncomeItem[]): number {
  return liveIncomes(items).reduce((sum, i) => sum + Math.abs(i.amount), 0);
}

export function incomesInMonth(items: readonly IncomeItem[], monthKey: string): IncomeItem[] {
  return liveIncomes(items).filter((i) => i.date.startsWith(`${monthKey}-`));
}

export function incomeTotalForMonth(items: readonly IncomeItem[], monthKey: string): number {
  return totalIncome(incomesInMonth(items, monthKey));
}

export function incomeTotalsByDate(
  items: readonly IncomeItem[],
  monthKey?: string,
): Map<string, number> {
  const map = new Map<string, number>();
  const list = monthKey ? incomesInMonth(items, monthKey) : liveIncomes(items);
  for (const i of list) map.set(i.date, (map.get(i.date) ?? 0) + Math.abs(i.amount));
  return map;
}

export function incomeTotalsByMonth(items: readonly IncomeItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const i of liveIncomes(items)) {
    const key = i.date.slice(0, 7);
    map.set(key, (map.get(key) ?? 0) + Math.abs(i.amount));
  }
  return map;
}

export function incomeByCategory(
  items: readonly IncomeItem[],
  monthKey?: string,
): { name: string; total: number }[] {
  const totals = new Map<string, number>();
  const list = monthKey ? incomesInMonth(items, monthKey) : liveIncomes(items);
  for (const i of list) totals.set(i.category, (totals.get(i.category) ?? 0) + Math.abs(i.amount));
  return Array.from(totals.entries())
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export function sortIncomesNewestFirst(items: readonly IncomeItem[]): IncomeItem[] {
  return [...items].sort((a, b) => b.occurredAt - a.occurredAt || b.createdAt - a.createdAt);
}
