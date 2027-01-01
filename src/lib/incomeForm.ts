import {
  type AccountItem,
  defaultAccountId,
  type ExpenseLink,
  expenseAccountId,
  isUsableAccount,
} from './accountBalance';
import { payerPersonId } from './expensePayer';
import type { IncomeItem } from './incomeTotals';

export type EntryMode = 'expense' | 'income';

export function parseEntryMode(raw: unknown): EntryMode {
  return raw === 'income' ? 'income' : 'expense';
}

export function lastUsedAccountId(
  accounts: readonly AccountItem[],
  incomes: readonly IncomeItem[],
  links: Iterable<ExpenseLink>,
): string | undefined {
  const usable = new Set(accounts.filter(isUsableAccount).map((a) => a.id));
  let best: { id: string; at: number } | undefined;
  const consider = (id: string, at: number) => {
    if (!usable.has(id)) return;
    if (!best || at > best.at) best = { id, at };
  };
  for (const i of incomes) if (!i.deletedAt) consider(i.accountId, i.createdAt);
  for (const l of links) consider(l.accountId, l.createdAt);
  return best?.id ?? defaultAccountId(accounts);
}

export function usableOr(
  accounts: readonly AccountItem[],
  id: string | undefined,
  fallback: string | undefined,
): string | undefined {
  return id && accounts.some((a) => a.id === id && isUsableAccount(a)) ? id : fallback;
}

export function initialExpenseAccountId(
  expenseId: string | undefined,
  accounts: readonly AccountItem[],
  links: ReadonlyMap<string, ExpenseLink>,
  fallback: string | undefined,
): string | undefined {
  if (!expenseId) return fallback;
  return expenseAccountId(expenseId, links, accounts) ?? fallback;
}

export function initialExpensePersonId(
  expenseId: string | undefined,
  links: ReadonlyMap<string, ExpenseLink>,
): string | undefined {
  return expenseId ? payerPersonId(links.get(expenseId)?.accountId) : undefined;
}

export function shouldLinkExpense(
  isEdit: boolean,
  chosen: string | undefined,
  initial: string | undefined,
): chosen is string {
  if (!chosen) return false;
  return !isEdit || chosen !== initial;
}

export function monthKeyForOffset(monthsAgo: number, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface IncomeDaySection {
  key: string;
  total: number;
  items: IncomeItem[];
}

export function groupIncomesByDay(items: readonly IncomeItem[]): IncomeDaySection[] {
  const sorted = [...items]
    .filter((i) => !i.deletedAt)
    .sort((a, b) => b.occurredAt - a.occurredAt || b.createdAt - a.createdAt);
  const groups = new Map<string, IncomeItem[]>();
  for (const i of sorted) {
    const list = groups.get(i.date) ?? [];
    list.push(i);
    groups.set(i.date, list);
  }
  return Array.from(groups.entries()).map(([key, list]) => ({
    key,
    total: list.reduce((sum, i) => sum + Math.abs(i.amount), 0),
    items: list,
  }));
}

export interface CashflowBars {
  incomeShare: number;
  spentShare: number;
  net: number;
}

export function cashflowBars(income: number, spent: number): CashflowBars {
  const inc = Math.max(0, income);
  const out = Math.max(0, spent);
  const max = Math.max(inc, out);
  return {
    incomeShare: max > 0 ? inc / max : 0,
    spentShare: max > 0 ? out / max : 0,
    net: inc - out,
  };
}
