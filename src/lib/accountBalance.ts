import type { AccountKind } from './accountMeta';
import type { GoalEntryItem, GoalItem } from './goalProgress';
import type { IncomeItem } from './incomeTotals';

export interface AccountItem {
  id: string;
  name: string;
  kind: AccountKind;
  icon: string;
  color: string;
  openingBalance: number;
  balanceStartAt: number;
  isDefault: boolean;
  archived: boolean;
  sortOrder: number;
  createdAt: number;
  deletedAt?: number;
}

export interface TransferItem {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  note?: string;
  date: string;
  time: string;
  occurredAt: number;
  createdAt: number;
  deletedAt?: number;
}

export interface ExpenseLink {
  expenseId: string;
  accountId: string;
  createdAt: number;
}

export interface ExpenseLike {
  id: string;
  amount: number;
  occurredAt?: number;
  date?: string;
  deletedAt?: number;
}

export function expenseTime(e: Pick<ExpenseLike, 'occurredAt' | 'date'>): number {
  if (typeof e.occurredAt === 'number' && Number.isFinite(e.occurredAt)) return e.occurredAt;
  const parsed = e.date ? new Date(`${e.date}T00:00:00`).getTime() : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface BalanceInputs {
  accounts: readonly AccountItem[];
  incomes: readonly IncomeItem[];
  expenses: readonly ExpenseLike[];
  links: readonly ExpenseLink[] | ReadonlyMap<string, ExpenseLink>;
  transfers: readonly TransferItem[];
  goals: readonly GoalItem[];
  goalEntries: readonly GoalEntryItem[];
}

export function clockNow(): number {
  return Date.now();
}

export const isLiveAccount = (a: AccountItem) => !a.deletedAt;
export const isUsableAccount = (a: AccountItem) => !a.deletedAt && !a.archived;

export function sortAccounts<T extends AccountItem>(accounts: readonly T[]): T[] {
  return [...accounts].sort(
    (a, b) =>
      Number(b.isDefault) - Number(a.isDefault) ||
      Number(a.archived) - Number(b.archived) ||
      a.sortOrder - b.sortOrder ||
      a.createdAt - b.createdAt ||
      a.id.localeCompare(b.id),
  );
}

export function defaultAccountId(accounts: readonly AccountItem[]): string | undefined {
  const usable = sortAccounts(accounts.filter(isUsableAccount));
  const flagged = usable.find((a) => a.isDefault);
  if (flagged) return flagged.id;
  if (usable.length) return usable[0].id;
  return sortAccounts(accounts.filter(isLiveAccount))[0]?.id;
}

function linkMap(links: BalanceInputs['links']): ReadonlyMap<string, ExpenseLink> {
  if (links instanceof Map) return links;
  const map = new Map<string, ExpenseLink>();
  for (const l of links as readonly ExpenseLink[]) map.set(l.expenseId, l);
  return map;
}

export function expenseAccountId(
  expenseId: string,
  links: BalanceInputs['links'],
  accounts: readonly AccountItem[],
  fallbackId: string | undefined = defaultAccountId(accounts),
): string | undefined {
  const link = linkMap(links).get(expenseId);
  if (link) return accounts.some((a) => a.id === link.accountId) ? link.accountId : undefined;
  return fallbackId;
}

export function expenseCountsForAccount(
  expense: ExpenseLike,
  account: Pick<AccountItem, 'balanceStartAt'>,
): boolean {
  if (expense.deletedAt) return false;
  return expenseTime(expense) >= account.balanceStartAt;
}

export function accountBalances(
  inputs: BalanceInputs,
  now: number = Date.now(),
): Map<string, number> {
  const { accounts } = inputs;
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const totals = new Map<string, number>(
    accounts.map((a) => [a.id, Math.round(a.openingBalance) || 0]),
  );
  const add = (id: string | undefined, delta: number) => {
    if (id === undefined || !totals.has(id)) return;
    totals.set(id, (totals.get(id) ?? 0) + delta);
  };
  const due = (at: number) => at <= now;

  for (const i of inputs.incomes)
    if (!i.deletedAt && due(i.occurredAt)) add(i.accountId, Math.abs(i.amount));

  const links = linkMap(inputs.links);
  const fallback = defaultAccountId(accounts);
  for (const e of inputs.expenses) {
    if (e.deletedAt || !due(expenseTime(e))) continue;
    const link = links.get(e.id);
    const accountId = link ? link.accountId : fallback;
    const account = accountId ? byId.get(accountId) : undefined;
    if (!account) continue;
    if (!expenseCountsForAccount(e, account)) continue;
    add(account.id, -Math.abs(e.amount));
  }

  for (const t of inputs.transfers) {
    if (t.deletedAt || !due(t.occurredAt) || t.fromAccountId === t.toAccountId) continue;
    add(t.fromAccountId, -Math.abs(t.amount));
    add(t.toAccountId, Math.abs(t.amount));
  }

  const liveGoals = new Set(inputs.goals.filter((g) => !g.deletedAt).map((g) => g.id));
  for (const e of inputs.goalEntries) {
    if (e.deletedAt || !liveGoals.has(e.goalId) || !due(e.occurredAt)) continue;
    add(e.accountId, e.kind === 'deposit' ? -Math.abs(e.amount) : Math.abs(e.amount));
  }
  return totals;
}

export function accountBalance(
  accountId: string,
  inputs: BalanceInputs,
  now: number = Date.now(),
): number {
  return accountBalances(inputs, now).get(accountId) ?? 0;
}

export interface AccountMovement {
  kind: 'income' | 'expense' | 'transferIn' | 'transferOut' | 'goalDeposit' | 'goalRelease';
  id: string;
  amount: number;
  occurredAt: number;
}

export function accountMovements(accountId: string, inputs: BalanceInputs): AccountMovement[] {
  const out: AccountMovement[] = [];
  const account = inputs.accounts.find((a) => a.id === accountId);
  if (!account) return out;
  for (const i of inputs.incomes) {
    if (!i.deletedAt && i.accountId === accountId)
      out.push({ kind: 'income', id: i.id, amount: Math.abs(i.amount), occurredAt: i.occurredAt });
  }
  const links = linkMap(inputs.links);
  const fallback = defaultAccountId(inputs.accounts);
  for (const e of inputs.expenses) {
    const link = links.get(e.id);
    const owner = link ? link.accountId : fallback;
    if (owner !== accountId || !expenseCountsForAccount(e, account)) continue;
    out.push({
      kind: 'expense',
      id: e.id,
      amount: -Math.abs(e.amount),
      occurredAt: expenseTime(e),
    });
  }
  for (const t of inputs.transfers) {
    if (t.deletedAt || t.fromAccountId === t.toAccountId) continue;
    if (t.fromAccountId === accountId)
      out.push({
        kind: 'transferOut',
        id: t.id,
        amount: -Math.abs(t.amount),
        occurredAt: t.occurredAt,
      });
    if (t.toAccountId === accountId)
      out.push({
        kind: 'transferIn',
        id: t.id,
        amount: Math.abs(t.amount),
        occurredAt: t.occurredAt,
      });
  }
  const liveGoals = new Set(inputs.goals.filter((g) => !g.deletedAt).map((g) => g.id));
  for (const e of inputs.goalEntries) {
    if (e.deletedAt || e.accountId !== accountId || !liveGoals.has(e.goalId)) continue;
    const deposit = e.kind === 'deposit';
    out.push({
      kind: deposit ? 'goalDeposit' : 'goalRelease',
      id: e.id,
      amount: deposit ? -Math.abs(e.amount) : Math.abs(e.amount),
      occurredAt: e.occurredAt,
    });
  }
  return out.sort((a, b) => b.occurredAt - a.occurredAt);
}
