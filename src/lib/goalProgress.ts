export type GoalStatus = 'active' | 'completed' | 'archived';
export type GoalEntryKind = 'deposit' | 'withdraw' | 'purchase';

export interface GoalItem {
  id: string;
  name: string;
  icon: string;
  color: string;
  targetAmount: number;
  targetDate?: number;
  status: GoalStatus;
  completedAt?: number;
  createdAt: number;
  deletedAt?: number;
}

export interface GoalEntryItem {
  id: string;
  goalId: string;
  accountId: string;
  kind: GoalEntryKind;
  amount: number;
  expenseId?: string;
  note?: string;
  date: string;
  time: string;
  occurredAt: number;
  createdAt: number;
  deletedAt?: number;
}

export interface GoalProgress {
  saved: number;
  remaining: number;
  percent: number;
  fraction: number;
  isReached: boolean;
  isCompleted: boolean;
  monthsLeft: number | null;
  monthlyNeeded: number | null;
  overdue: boolean;
}

export function goalSaved(entries: readonly GoalEntryItem[]): number {
  let saved = 0;
  for (const e of entries) {
    if (e.deletedAt) continue;
    if (e.kind === 'deposit') saved += Math.abs(e.amount);
    else if (e.kind === 'withdraw') saved -= Math.abs(e.amount);
  }
  return Math.max(0, saved);
}

export function goalHeld(entries: readonly GoalEntryItem[]): number {
  let held = 0;
  for (const e of entries) {
    if (e.deletedAt) continue;
    if (e.kind === 'deposit') held += Math.abs(e.amount);
    else held -= Math.abs(e.amount);
  }
  return Math.max(0, held);
}

export function goalPurchase(entries: readonly GoalEntryItem[]): GoalEntryItem | undefined {
  return entries.find((e) => !e.deletedAt && e.kind === 'purchase');
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function monthsUntil(targetDate: number, now: number = Date.now()): number {
  const from = new Date(now);
  const to = new Date(targetDate);
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() > from.getDate()) months += 1;
  return Math.max(0, months);
}

export function goalProgress(
  goal: GoalItem,
  entries: readonly GoalEntryItem[],
  now: number = Date.now(),
): GoalProgress {
  const saved = goalSaved(entries);
  const target = Math.max(0, goal.targetAmount);
  const remaining = Math.max(0, target - saved);
  const fraction = target > 0 ? Math.min(1, Math.max(0, saved / target)) : saved > 0 ? 1 : 0;
  const percent = clampPercent(Math.floor(fraction * 100));
  const isCompleted = goal.status === 'completed';
  const isReached = target > 0 && saved >= target;
  let monthsLeft: number | null = null;
  let monthlyNeeded: number | null = null;
  let overdue = false;
  if (goal.targetDate !== undefined && goal.status === 'active') {
    monthsLeft = monthsUntil(goal.targetDate, now);
    const dayAfter = new Date(goal.targetDate);
    dayAfter.setHours(24, 0, 0, 0);
    overdue = dayAfter.getTime() <= now && remaining > 0;
    monthlyNeeded =
      remaining === 0 ? 0 : Math.ceil(remaining / Math.max(1, monthsLeft) / 100) * 100;
  }
  return {
    saved,
    remaining,
    percent,
    fraction,
    isReached,
    isCompleted,
    monthsLeft,
    monthlyNeeded,
    overdue,
  };
}

export function entriesByGoal(entries: readonly GoalEntryItem[]): Map<string, GoalEntryItem[]> {
  const map = new Map<string, GoalEntryItem[]>();
  for (const e of entries) {
    const list = map.get(e.goalId) ?? [];
    list.push(e);
    map.set(e.goalId, list);
  }
  return map;
}

export function holdsMoney(goal: GoalItem): boolean {
  return !goal.deletedAt;
}

export function totalSavedInGoals(
  goals: readonly GoalItem[],
  entries: readonly GoalEntryItem[],
): number {
  const byGoal = entriesByGoal(entries);
  return goals.filter(holdsMoney).reduce((sum, g) => sum + goalHeld(byGoal.get(g.id) ?? []), 0);
}

export function canWithdraw(saved: number, amount: number): boolean {
  return Number.isSafeInteger(amount) && amount > 0 && amount <= saved;
}

export function formatPercent(percent: number): string {
  return `${Math.round(clampPercent(percent))}%`;
}

export function sortGoals(goals: readonly GoalItem[]): GoalItem[] {
  const rank: Record<GoalStatus, number> = { active: 0, completed: 1, archived: 2 };
  return [...goals].sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      (a.targetDate ?? Number.MAX_SAFE_INTEGER) - (b.targetDate ?? Number.MAX_SAFE_INTEGER) ||
      b.createdAt - a.createdAt,
  );
}
