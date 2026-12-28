import {
  type AccountMovement,
  accountMovements,
  type BalanceInputs,
  type ExpenseLike,
  type TransferItem,
} from './accountBalance';
import { isoDateFor } from './dateGroup';
import type { GoalEntryItem, GoalItem } from './goalProgress';
import type { IncomeItem } from './incomeTotals';

export interface ActivityEntry<E extends ExpenseLike = ExpenseLike> {
  key: string;
  kind: AccountMovement['kind'];
  id: string;
  amount: number;
  occurredAt: number;
  day: string;
  expense?: E;
  income?: IncomeItem;
  transfer?: TransferItem;
  goalEntry?: GoalEntryItem;
  goal?: GoalItem;
  otherAccountId?: string;
}

export interface ActivityDay<E extends ExpenseLike = ExpenseLike> {
  key: string;
  net: number;
  entries: ActivityEntry<E>[];
}

export interface ActivityInputs<E extends ExpenseLike> extends BalanceInputs {
  expenses: readonly E[];
}

export function accountActivity<E extends ExpenseLike>(
  accountId: string,
  inputs: ActivityInputs<E>,
): ActivityEntry<E>[] {
  const expenses = new Map(inputs.expenses.map((e) => [e.id, e]));
  const incomes = new Map(inputs.incomes.map((i) => [i.id, i]));
  const transfers = new Map(inputs.transfers.map((t) => [t.id, t]));
  const goalEntries = new Map(inputs.goalEntries.map((g) => [g.id, g]));
  const goals = new Map(inputs.goals.map((g) => [g.id, g]));
  return accountMovements(accountId, inputs).map((m) => {
    const entry: ActivityEntry<E> = {
      key: `${m.kind}:${m.id}`,
      kind: m.kind,
      id: m.id,
      amount: m.amount,
      occurredAt: m.occurredAt,
      day: isoDateFor(new Date(m.occurredAt)),
    };
    if (m.kind === 'expense') entry.expense = expenses.get(m.id);
    else if (m.kind === 'income') entry.income = incomes.get(m.id);
    else if (m.kind === 'transferIn' || m.kind === 'transferOut') {
      const transfer = transfers.get(m.id);
      entry.transfer = transfer;
      entry.otherAccountId =
        m.kind === 'transferIn' ? transfer?.fromAccountId : transfer?.toAccountId;
    } else {
      const goalEntry = goalEntries.get(m.id);
      entry.goalEntry = goalEntry;
      entry.goal = goalEntry ? goals.get(goalEntry.goalId) : undefined;
    }
    return entry;
  });
}

export function groupActivityByDay<E extends ExpenseLike>(
  entries: readonly ActivityEntry<E>[],
): ActivityDay<E>[] {
  const days = new Map<string, ActivityDay<E>>();
  for (const entry of entries) {
    let day = days.get(entry.day);
    if (!day) {
      day = { key: entry.day, net: 0, entries: [] };
      days.set(entry.day, day);
    }
    day.entries.push(entry);
    day.net += entry.amount;
  }
  return Array.from(days.values()).sort((a, b) => b.key.localeCompare(a.key));
}

export function signedAmountLabel(amount: number, format: (paisas: number) => string): string {
  if (amount === 0) return format(0);
  return `${amount > 0 ? '+' : '−'} ${format(Math.abs(amount))}`;
}
