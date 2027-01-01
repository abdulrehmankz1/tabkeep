import { Model, Q } from '@nozbe/watermelondb';
import { isExpiredInBin } from '../../lib/bin';
import { formatDisplayTime, isoDateFor } from '../../lib/dateGroup';
import {
  goalHeld,
  type GoalEntryItem,
  type GoalEntryKind,
  type GoalItem,
  type GoalStatus,
} from '../../lib/goalProgress';
import { database } from '../index';
import Account from '../models/Account';
import Expense from '../models/Expense';
import ExpenseAccount from '../models/ExpenseAccount';
import Goal from '../models/Goal';
import GoalEntry from '../models/GoalEntry';
import { writeWithExpenseLedger } from './expenseLedger';
import { assertPositivePaisas } from './incomes';
import { upsertOps } from './upsert';

export const GOAL_NAME_MAX_LENGTH = 40;
const STATUSES: GoalStatus[] = ['active', 'completed', 'archived'];
const KINDS: GoalEntryKind[] = ['deposit', 'withdraw', 'purchase'];

export interface NewGoalInput {
  name: string;
  icon: string;
  color: string;
  targetAmount: number;
  targetDate?: Date | null;
}

export type GoalPatch = Partial<NewGoalInput>;

export interface NewGoalEntryInput {
  accountId: string;
  kind: 'deposit' | 'withdraw';
  amount: number;
  note?: string;
  occurredAt: Date;
}

export interface MarkBoughtInput {
  accountId: string;
  price: number;
  createExpense: boolean;
  category: string;
  note?: string;
  occurredAt: Date;
}

export interface MarkBoughtResult {
  purchaseEntryId?: string;
  expenseId?: string;
}

export interface RawGoalRecord {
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

export interface RawGoalEntryRecord {
  id: string;
  goalId: string;
  accountId: string;
  expenseId?: string;
  kind: GoalEntryKind;
  amount: number;
  note?: string;
  occurredAt: number;
  createdAt: number;
  deletedAt?: number;
}

const goals = () => database.get<Goal>('goals');
const entries = () => database.get<GoalEntry>('goal_entries');
const expenses = () => database.get<Expense>('expenses');
const expenseLinks = () => database.get<ExpenseAccount>('expense_accounts');

async function assertAccount(accountId: string) {
  if (typeof accountId !== 'string' || !accountId) throw new Error('Choose an account.');
  const account = await database.get<Account>('accounts').find(accountId);
  if (account.deletedAt !== undefined) throw new Error('Account is in the bin.');
}

function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('Goal name must be text.');
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('Goal name is required.');
  if (Array.from(name).length > GOAL_NAME_MAX_LENGTH)
    throw new Error(`Goal name must be at most ${GOAL_NAME_MAX_LENGTH} characters.`);
  return name;
}

function cleanNote(note: string | undefined): string | undefined {
  return typeof note === 'string' && note.trim() ? note.trim() : undefined;
}

function toTime(date: Date | null | undefined): number | undefined {
  if (date === null || date === undefined) return undefined;
  const ms = date instanceof Date ? date.getTime() : NaN;
  if (!Number.isFinite(ms)) throw new Error('Date must be valid.');
  return ms;
}

export function toGoalItem(record: Goal): GoalItem {
  return {
    id: record.id,
    name: record.name,
    icon: record.icon,
    color: record.color,
    targetAmount: record.targetAmount,
    targetDate: record.targetDate,
    status: STATUSES.includes(record.status) ? record.status : 'active',
    completedAt: record.completedAt,
    createdAt: record.createdAt,
    deletedAt: record.deletedAt,
  };
}

export function toGoalEntryItem(record: GoalEntry): GoalEntryItem {
  const occurred = new Date(record.occurredAt);
  return {
    id: record.id,
    goalId: record.goalId,
    accountId: record.accountId,
    kind: KINDS.includes(record.kind) ? record.kind : 'deposit',
    amount: record.amount,
    expenseId: record.expenseId,
    note: record.note,
    date: isoDateFor(occurred),
    time: formatDisplayTime(occurred),
    occurredAt: record.occurredAt,
    createdAt: record.createdAt,
    deletedAt: record.deletedAt,
  };
}

export async function fetchAllGoals(): Promise<{ goals: GoalItem[]; entries: GoalEntryItem[] }> {
  const [goalRecords, entryRecords] = await Promise.all([
    goals().query(Q.sortBy('created_at', Q.desc)).fetch(),
    entries().query(Q.sortBy('occurred_at', Q.desc), Q.sortBy('created_at', Q.desc)).fetch(),
  ]);
  return { goals: goalRecords.map(toGoalItem), entries: entryRecords.map(toGoalEntryItem) };
}

async function findLiveGoal(id: string): Promise<Goal> {
  const goal = await goals().find(id);
  if (goal.deletedAt !== undefined) throw new Error('Goal is in the bin.');
  return goal;
}

async function entriesFor(goalId: string): Promise<GoalEntry[]> {
  return entries().query(Q.where('goal_id', goalId)).fetch();
}

export async function createGoal(
  input: NewGoalInput,
  createdAt: Date = new Date(),
): Promise<GoalItem> {
  const name = cleanName(input.name);
  assertPositivePaisas(input.targetAmount);
  const targetDate = toTime(input.targetDate);
  let created!: Goal;
  await database.write(async () => {
    created = await goals().create((g) => {
      g.name = name;
      g.icon = input.icon;
      g.color = input.color;
      g.targetAmount = input.targetAmount;
      g.targetDate = targetDate;
      g.status = 'active';
      g.createdAt = createdAt.getTime();
    });
  });
  return toGoalItem(created);
}

export async function updateGoal(id: string, patch: GoalPatch): Promise<GoalItem> {
  const name = patch.name !== undefined ? cleanName(patch.name) : undefined;
  if (patch.targetAmount !== undefined) assertPositivePaisas(patch.targetAmount);
  const targetDate = patch.targetDate !== undefined ? toTime(patch.targetDate) : undefined;
  let updated!: Goal;
  await database.write(async () => {
    const goal = await findLiveGoal(id);
    updated = await goal.update((g) => {
      if (name !== undefined) g.name = name;
      if (patch.icon !== undefined) g.icon = patch.icon;
      if (patch.color !== undefined) g.color = patch.color;
      if (patch.targetAmount !== undefined) g.targetAmount = patch.targetAmount;
      if (patch.targetDate !== undefined) g.targetDate = targetDate;
    });
  });
  return toGoalItem(updated);
}

export async function setGoalStatus(id: string, status: 'active' | 'archived'): Promise<GoalItem> {
  let updated!: Goal;
  await database.write(async () => {
    const goal = await findLiveGoal(id);
    if (goal.status === 'completed') throw new Error('Goal is already completed.');
    updated = await goal.update((g) => {
      g.status = status;
    });
  });
  return toGoalItem(updated);
}

export async function addGoalEntry(
  goalId: string,
  input: NewGoalEntryInput,
  createdAt: Date = new Date(),
): Promise<GoalEntryItem> {
  assertPositivePaisas(input.amount);
  if (input.kind !== 'deposit' && input.kind !== 'withdraw')
    throw new Error('Entry kind must be deposit or withdraw.');
  const occurredAt = toTime(input.occurredAt);
  if (occurredAt === undefined) throw new Error('Date must be valid.');
  let created!: GoalEntry;
  await database.write(async () => {
    const goal = await findLiveGoal(goalId);
    if (goal.status !== 'active') throw new Error('Goal is not active.');
    await assertAccount(input.accountId);
    if (input.kind === 'withdraw') {
      const held = goalHeld((await entriesFor(goalId)).map(toGoalEntryItem));
      if (input.amount > held) throw new Error('Cannot withdraw more than is saved.');
    }
    created = await entries().create((e) => {
      e.goalId = goalId;
      e.accountId = input.accountId;
      e.kind = input.kind;
      e.amount = input.amount;
      e.note = cleanNote(input.note);
      e.occurredAt = occurredAt;
      e.createdAt = createdAt.getTime();
    });
  });
  return toGoalEntryItem(created);
}

function savedWith(list: GoalEntry[], id: string, deletedAt: number | undefined): number {
  let saved = 0;
  for (const e of list) {
    const dead = e.id === id ? deletedAt !== undefined : e.deletedAt !== undefined;
    if (dead) continue;
    if (e.kind === 'deposit') saved += e.amount;
    else saved -= e.amount;
  }
  return saved;
}

export interface GoalEntryPatch {
  accountId?: string;
  amount?: number;
  note?: string | null;
  occurredAt?: Date;
}

export async function updateGoalEntry(
  entryId: string,
  patch: GoalEntryPatch,
): Promise<GoalEntryItem> {
  if (patch.amount !== undefined) assertPositivePaisas(patch.amount);
  const occurredAt = patch.occurredAt !== undefined ? toTime(patch.occurredAt) : undefined;
  if (patch.occurredAt !== undefined && occurredAt === undefined)
    throw new Error('Date must be valid.');
  let updated!: GoalEntry;
  await database.write(async () => {
    const entry = await entries().find(entryId);
    if (entry.deletedAt !== undefined) throw new Error('Entry is deleted.');
    if (entry.kind === 'purchase') throw new Error('A purchase cannot be edited.');
    const goal = await findLiveGoal(entry.goalId);
    if (goal.status !== 'active') throw new Error('Goal is not active.');
    if (patch.accountId !== undefined) await assertAccount(patch.accountId);
    const nextAmount = patch.amount ?? entry.amount;
    let held = 0;
    for (const e of await entriesFor(entry.goalId)) {
      if (e.deletedAt !== undefined) continue;
      const amount = e.id === entryId ? nextAmount : e.amount;
      held += e.kind === 'deposit' ? amount : -amount;
    }
    if (held < 0) {
      throw new Error(
        entry.kind === 'withdraw'
          ? 'Cannot withdraw more than is saved.'
          : 'This deposit covers a later withdrawal.',
      );
    }
    updated = await entry.update((e) => {
      if (patch.accountId !== undefined) e.accountId = patch.accountId;
      e.amount = nextAmount;
      if (patch.note !== undefined) e.note = cleanNote(patch.note ?? undefined);
      if (occurredAt !== undefined) e.occurredAt = occurredAt;
    });
  });
  return toGoalEntryItem(updated);
}

export async function deleteGoalEntry(entryId: string, now: number = Date.now()): Promise<void> {
  await database.write(async () => {
    const entry = await entries().find(entryId);
    if (entry.deletedAt !== undefined) return;
    if (entry.kind === 'purchase') throw new Error('Use undo on the goal to remove a purchase.');
    const goal = await findLiveGoal(entry.goalId);
    if (goal.status !== 'active') throw new Error('Goal is not active.');
    if (savedWith(await entriesFor(entry.goalId), entryId, now) < 0) {
      throw new Error('This deposit covers a later withdrawal.');
    }
    await entry.update((e) => {
      e.deletedAt = now;
    });
  });
}

export async function permanentlyDeleteGoalEntry(entryId: string): Promise<void> {
  await database.write(async () => {
    const entry = await entries().find(entryId);
    await entry.destroyPermanently();
  });
}

export async function restoreGoalEntry(entryId: string): Promise<void> {
  await database.write(async () => {
    const entry = await entries().find(entryId);
    if (entry.deletedAt === undefined) return;
    await findLiveGoal(entry.goalId);
    if (savedWith(await entriesFor(entry.goalId), entryId, undefined) < 0) {
      throw new Error('Not enough saved to restore this withdrawal.');
    }
    await entry.update((e) => {
      e.deletedAt = undefined;
    });
  });
}

export async function markGoalBought(
  goalId: string,
  input: MarkBoughtInput,
  createdAt: Date = new Date(),
): Promise<MarkBoughtResult> {
  if (input.createExpense) assertPositivePaisas(input.price);
  const occurredAt = toTime(input.occurredAt);
  if (occurredAt === undefined) throw new Error('Date must be valid.');
  const result: MarkBoughtResult = {};
  await database.write(async () => {
    const goal = await findLiveGoal(goalId);
    if (goal.status !== 'active') throw new Error('Goal is not active.');
    await assertAccount(input.accountId);
    const note = cleanNote(input.note) ?? goal.name;
    const held = goalHeld((await entriesFor(goalId)).map(toGoalEntryItem));
    const ops: Model[] = [
      goal.prepareUpdate((g) => {
        g.status = 'completed';
        g.completedAt = createdAt.getTime();
      }),
    ];
    let expenseId: string | undefined;
    if (input.createExpense) {
      const expense = expenses().prepareCreate((e) => {
        e.amount = -input.price;
        e.category = input.category && input.category.trim() ? input.category.trim() : 'Other';
        e.note = note;
        e.occurredAt = new Date(occurredAt);
        e.source = 'manual';
        e.createdAt = createdAt;
      });
      expenseId = expense.id;
      ops.push(
        expense,
        expenseLinks().prepareCreate((l) => {
          l._raw.id = expense.id;
          l.expenseId = expense.id;
          l.accountId = input.accountId;
          l.createdAt = createdAt.getTime();
        }),
      );
      result.expenseId = expense.id;
    }
    if (held > 0) {
      const purchase = entries().prepareCreate((e) => {
        e.goalId = goalId;
        e.accountId = input.accountId;
        e.kind = 'purchase';
        e.amount = held;
        e.expenseId = expenseId;
        e.note = note;
        e.occurredAt = occurredAt;
        e.createdAt = createdAt.getTime();
      });
      ops.push(purchase);
      result.purchaseEntryId = purchase.id;
    }
    await database.batch(ops);
  });
  return result;
}

export async function undoGoalBought(
  goalId: string,
  expenseId?: string,
  now: number = Date.now(),
): Promise<void> {
  await writeWithExpenseLedger(async () => {
    const goal = await goals().find(goalId);
    if (goal.status !== 'completed') return [];
    const purchases = (await entriesFor(goalId)).filter(
      (e) => e.kind === 'purchase' && e.deletedAt === undefined,
    );
    const ops: Model[] = [
      ...purchases.map((e) =>
        e.prepareUpdate((x) => {
          x.deletedAt = now;
        }),
      ),
      goal.prepareUpdate((g) => {
        g.status = 'active';
        g.completedAt = undefined;
      }),
    ];
    const expenseIds = new Set(
      [expenseId, ...purchases.map((p) => p.expenseId)].filter((id): id is string => !!id),
    );
    for (const id of expenseIds) {
      try {
        ops.push((await expenses().find(id)).prepareDestroyPermanently());
      } catch {}
      try {
        ops.push((await expenseLinks().find(id)).prepareDestroyPermanently());
      } catch {}
    }
    await database.batch(ops);
    return [...expenseIds];
  });
}

export async function moveGoalToBin(id: string, now: number = Date.now()): Promise<void> {
  await database.write(async () => {
    const goal = await goals().find(id);
    if (goal.deletedAt !== undefined) return;
    await goal.update((g) => {
      g.deletedAt = now;
    });
  });
}

export async function restoreGoal(id: string): Promise<void> {
  await database.write(async () => {
    const goal = await goals().find(id);
    if (goal.deletedAt === undefined) return;
    await goal.update((g) => {
      g.deletedAt = undefined;
    });
  });
}

export async function permanentlyDeleteGoal(id: string): Promise<void> {
  await database.write(async () => {
    const goal = await goals().find(id);
    const list = await entriesFor(id);
    await database.batch(
      goal.prepareDestroyPermanently(),
      ...list.map((e) => e.prepareDestroyPermanently()),
    );
  });
}

export async function purgeExpiredGoals(): Promise<number> {
  let count = 0;
  await database.write(async () => {
    const binnedGoals = (
      await goals()
        .query(Q.where('deleted_at', Q.notEq(null)))
        .fetch()
    ).filter((g) => g.deletedAt !== undefined && isExpiredInBin(g.deletedAt));
    const deadGoalIds = new Set(binnedGoals.map((g) => g.id));
    const goalEntries = deadGoalIds.size
      ? await entries()
          .query(Q.where('goal_id', Q.oneOf([...deadGoalIds])))
          .fetch()
      : [];
    const binnedEntries = (
      await entries()
        .query(Q.where('deleted_at', Q.notEq(null)))
        .fetch()
    ).filter(
      (e) => !deadGoalIds.has(e.goalId) && e.deletedAt !== undefined && isExpiredInBin(e.deletedAt),
    );
    const doomed = [...binnedGoals, ...goalEntries, ...binnedEntries];
    count = binnedGoals.length;
    if (doomed.length === 0) return;
    await database.batch(...doomed.map((r) => r.prepareDestroyPermanently()));
  });
  return count;
}

export async function fetchAllGoalsRaw(): Promise<{
  goals: RawGoalRecord[];
  goalEntries: RawGoalEntryRecord[];
}> {
  const [goalRecords, entryRecords] = await Promise.all([
    goals().query().fetch(),
    entries().query().fetch(),
  ]);
  return {
    goals: goalRecords.map((g) => ({
      id: g.id,
      name: g.name,
      icon: g.icon,
      color: g.color,
      targetAmount: g.targetAmount,
      targetDate: g.targetDate,
      status: STATUSES.includes(g.status) ? g.status : 'active',
      completedAt: g.completedAt,
      createdAt: g.createdAt,
      deletedAt: g.deletedAt,
    })),
    goalEntries: entryRecords.map((e) => ({
      id: e.id,
      goalId: e.goalId,
      accountId: e.accountId,
      expenseId: e.expenseId,
      kind: KINDS.includes(e.kind) ? e.kind : 'deposit',
      amount: e.amount,
      note: e.note,
      occurredAt: e.occurredAt,
      createdAt: e.createdAt,
      deletedAt: e.deletedAt,
    })),
  };
}

export async function prepareReplaceAllGoals(
  goalRecords: RawGoalRecord[],
  entryRecords: RawGoalEntryRecord[],
): Promise<Model[]> {
  const [existingGoals, existingEntries] = await Promise.all([
    goals().query().fetch(),
    entries().query().fetch(),
  ]);
  const goalIds = new Set<string>();
  const freshGoals = goalRecords.filter((g) => !goalIds.has(g.id) && !!goalIds.add(g.id));
  const entryIds = new Set<string>();
  const freshEntries = entryRecords.filter(
    (e) => goalIds.has(e.goalId) && !entryIds.has(e.id) && !!entryIds.add(e.id),
  );
  return [
    ...upsertOps(goals(), existingGoals, freshGoals, (g, input) => {
      g.name = input.name;
      g.icon = input.icon;
      g.color = input.color;
      g.targetAmount = input.targetAmount;
      g.targetDate = input.targetDate ?? undefined;
      g.status = STATUSES.includes(input.status) ? input.status : 'active';
      g.completedAt = input.completedAt ?? undefined;
      g.createdAt = input.createdAt;
      g.deletedAt = input.deletedAt ?? undefined;
    }),
    ...upsertOps(entries(), existingEntries, freshEntries, (e, input) => {
      e.goalId = input.goalId;
      e.accountId = input.accountId;
      e.kind = KINDS.includes(input.kind) ? input.kind : 'deposit';
      e.amount = input.amount;
      e.expenseId = input.expenseId ?? undefined;
      e.note = cleanNote(input.note);
      e.occurredAt = input.occurredAt;
      e.createdAt = input.createdAt;
      e.deletedAt = input.deletedAt ?? undefined;
    }),
  ];
}
