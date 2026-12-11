export const FALLBACK_CATEGORIES = ['Food', 'Transport', 'Bills', 'Rent', 'Other'] as const;
export const RECENT_SLOTS = 5;

export interface CategoryUse {
  category: string;
  occurredAt?: number;
  date?: string;
  deletedAt?: number;
}

function usedAt(e: CategoryUse): number {
  if (typeof e.occurredAt === 'number') return e.occurredAt;
  const parsed = e.date ? Date.parse(e.date) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

export function recentCategories(
  expenses: readonly CategoryUse[],
  current: string,
  known?: readonly string[],
  slots: number = RECENT_SLOTS,
): string[] {
  const isKnown = (name: string) => !known || known.includes(name);
  const live = expenses.filter((e) => !e.deletedAt && !!e.category && isKnown(e.category));
  const sorted = live
    .map((e, i) => ({ e, i }))
    .sort((a, b) => usedAt(b.e) - usedAt(a.e) || a.i - b.i)
    .map(({ e }) => e.category);
  const out: string[] = [];
  for (const name of sorted) {
    if (out.length >= slots) break;
    if (!out.includes(name)) out.push(name);
  }
  for (const name of [...FALLBACK_CATEGORIES.filter(isKnown), ...(known ?? [])]) {
    if (out.length >= slots) break;
    if (!out.includes(name)) out.push(name);
  }
  if (current && !out.includes(current)) out[Math.min(out.length, slots) - 1] = current;
  return out;
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}
