import type { IconName } from '../components/icons';
import { CATEGORY_PALETTE } from './categories';
import {
  entriesByGoal,
  goalProgress,
  type GoalEntryItem,
  type GoalItem,
  type GoalProgress,
} from './goalProgress';

export const GOAL_ICONS: IconName[] = [
  'gift',
  'phone',
  'car',
  'home',
  'plane',
  'education',
  'health',
  'bag',
  'cart',
  'shirt',
  'game',
  'baby',
  'paw',
  'briefcase',
  'wallet',
  'lock',
  'dumbbell',
  'film',
];

export const DEFAULT_GOAL_ICON: IconName = 'gift';
export const DEFAULT_GOAL_COLOR = CATEGORY_PALETTE[0].dark;

export function goalIconOrDefault(icon: unknown): IconName {
  return typeof icon === 'string' && (GOAL_ICONS as string[]).includes(icon)
    ? (icon as IconName)
    : DEFAULT_GOAL_ICON;
}

export function goalColorOrDefault(color: unknown): string {
  return typeof color === 'string' && CATEGORY_PALETTE.some((p) => p.dark === color)
    ? color
    : DEFAULT_GOAL_COLOR;
}

export interface GoalListRow {
  goal: GoalItem;
  progress: GoalProgress;
  held: number;
}

export interface GoalsOverview {
  active: GoalListRow[];
  done: GoalListRow[];
  totalSaved: number;
  totalTarget: number;
  fraction: number;
}

export function goalsOverview(
  goals: readonly GoalItem[],
  entries: readonly GoalEntryItem[],
  now: number = Date.now(),
): GoalsOverview {
  const byGoal = entriesByGoal(entries);
  const rows = goals
    .filter((g) => !g.deletedAt)
    .map((goal) => {
      const list = byGoal.get(goal.id) ?? [];
      const progress = goalProgress(goal, list, now);
      return { goal, progress, held: goal.status === 'completed' ? 0 : progress.saved };
    });
  const active = rows
    .filter((r) => r.goal.status === 'active')
    .sort(
      (a, b) =>
        (a.goal.targetDate ?? Number.MAX_SAFE_INTEGER) -
          (b.goal.targetDate ?? Number.MAX_SAFE_INTEGER) || b.goal.createdAt - a.goal.createdAt,
    );
  const done = rows
    .filter((r) => r.goal.status !== 'active')
    .sort(
      (a, b) => (b.goal.completedAt ?? b.goal.createdAt) - (a.goal.completedAt ?? a.goal.createdAt),
    );
  const totalSaved = active.reduce((sum, r) => sum + r.progress.saved, 0);
  const totalTarget = active.reduce((sum, r) => sum + Math.max(0, r.goal.targetAmount), 0);
  const fraction = totalTarget > 0 ? Math.min(1, totalSaved / totalTarget) : 0;
  return { active, done, totalSaved, totalTarget, fraction };
}

export interface GoalEntryDay {
  key: string;
  date: string;
  entries: GoalEntryItem[];
  net: number;
}

export function signedGoalEntryAmount(entry: GoalEntryItem): number {
  return entry.kind === 'deposit' ? Math.abs(entry.amount) : -Math.abs(entry.amount);
}

export function groupGoalEntriesByDay(entries: readonly GoalEntryItem[]): GoalEntryDay[] {
  const live = entries
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.occurredAt - a.occurredAt || b.createdAt - a.createdAt);
  const days: GoalEntryDay[] = [];
  for (const entry of live) {
    let day = days[days.length - 1];
    if (!day || day.date !== entry.date) {
      day = { key: entry.date, date: entry.date, entries: [], net: 0 };
      days.push(day);
    }
    day.entries.push(entry);
    day.net += signedGoalEntryAmount(entry);
  }
  return days;
}

export type WithdrawIssue = 'empty' | 'tooMuch' | null;

export function withdrawIssue(amount: number, held: number): WithdrawIssue {
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'empty';
  return amount > held ? 'tooMuch' : null;
}

export function exceedsBalance(amount: number, balance: number): boolean {
  return amount > 0 && amount > balance;
}

export function justReached(before: GoalProgress | undefined, after: GoalProgress | undefined) {
  return !!before && !!after && !before.isReached && after.isReached;
}
