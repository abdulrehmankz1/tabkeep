import { accountBalances, type BalanceInputs, isUsableAccount } from './accountBalance';
import { totalSavedInGoals } from './goalProgress';
import type { IncomeItem } from './incomeTotals';
import { incomeTotalForMonth } from './incomeTotals';

export interface SpendLike {
  amount: number;
  date: string;
  deletedAt?: number;
}

export function totalAvailable(inputs: BalanceInputs, now: number = Date.now()): number {
  const balances = accountBalances(inputs, now);
  return inputs.accounts
    .filter(isUsableAccount)
    .reduce((sum, a) => sum + (balances.get(a.id) ?? 0), 0);
}

export function goalsHeld(inputs: Pick<BalanceInputs, 'goals' | 'goalEntries'>): number {
  return totalSavedInGoals(inputs.goals, inputs.goalEntries);
}

export function netWorth(inputs: BalanceInputs, now: number = Date.now()): number {
  return totalAvailable(inputs, now) + goalsHeld(inputs);
}

export interface MoneySummary {
  available: number;
  savedInGoals: number;
  netWorth: number;
}

export function moneySummary(inputs: BalanceInputs, now: number = Date.now()): MoneySummary {
  const available = totalAvailable(inputs, now);
  const savedInGoals = goalsHeld(inputs);
  return { available, savedInGoals, netWorth: available + savedInGoals };
}

export function totalSpent(expenses: readonly SpendLike[], monthKey?: string): number {
  let sum = 0;
  for (const e of expenses) {
    if (e.deletedAt) continue;
    if (monthKey && !e.date.startsWith(`${monthKey}-`)) continue;
    sum += Math.abs(e.amount);
  }
  return sum;
}

export interface MonthCashflow {
  income: number;
  spent: number;
  net: number;
}

export function monthCashflow(
  incomes: readonly IncomeItem[],
  expenses: readonly SpendLike[],
  monthKey: string,
): MonthCashflow {
  const income = incomeTotalForMonth(incomes, monthKey);
  const spent = totalSpent(expenses, monthKey);
  return { income, spent, net: income - spent };
}
