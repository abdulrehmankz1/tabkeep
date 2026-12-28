import { useMemo } from 'react';
import { accountBalances, type BalanceInputs, clockNow } from '../lib/accountBalance';
import {
  goalsHeld,
  moneySummary,
  type MoneySummary,
  netWorth as netWorthOf,
  totalAvailable as totalAvailableOf,
} from '../lib/availableBalance';
import {
  entriesByGoal,
  goalHeld,
  goalProgress as goalProgressOf,
  type GoalProgress,
  goalSaved as goalSavedOf,
} from '../lib/goalProgress';
import { useAccountsStore } from './useAccountsStore';
import { useExpensesStore } from './useExpensesStore';
import { useGoalsStore } from './useGoalsStore';
import { useIncomeStore } from './useIncomeStore';

export function selectBalanceInputs(): BalanceInputs {
  const a = useAccountsStore.getState();
  const g = useGoalsStore.getState();
  return {
    accounts: a.accounts,
    transfers: a.transfers,
    links: a.links,
    incomes: useIncomeStore.getState().incomes,
    expenses: useExpensesStore.getState().expenses,
    goals: g.goals,
    goalEntries: g.entries,
  };
}

export function balanceByAccount(accountId: string, now: number = Date.now()): number {
  return accountBalances(selectBalanceInputs(), now).get(accountId) ?? 0;
}

export function totalAvailable(now: number = Date.now()): number {
  return totalAvailableOf(selectBalanceInputs(), now);
}

export function netWorth(now: number = Date.now()): number {
  return netWorthOf(selectBalanceInputs(), now);
}

export function goalSaved(goalId: string): number {
  return goalSavedOf(useGoalsStore.getState().entries.filter((e) => e.goalId === goalId));
}

export function goalProgress(goalId: string, now: number = Date.now()): GoalProgress | undefined {
  const { goals, entries } = useGoalsStore.getState();
  const goal = goals.find((g) => g.id === goalId);
  return goal
    ? goalProgressOf(
        goal,
        entries.filter((e) => e.goalId === goalId),
        now,
      )
    : undefined;
}

export function useBalanceInputs(): BalanceInputs {
  const accounts = useAccountsStore((s) => s.accounts);
  const transfers = useAccountsStore((s) => s.transfers);
  const links = useAccountsStore((s) => s.links);
  const incomes = useIncomeStore((s) => s.incomes);
  const expenses = useExpensesStore((s) => s.expenses);
  const goals = useGoalsStore((s) => s.goals);
  const goalEntries = useGoalsStore((s) => s.entries);
  return useMemo(
    () => ({ accounts, transfers, links, incomes, expenses, goals, goalEntries }),
    [accounts, transfers, links, incomes, expenses, goals, goalEntries],
  );
}

export function useAccountBalances(now?: number): Map<string, number> {
  const inputs = useBalanceInputs();
  return useMemo(() => accountBalances(inputs, now ?? clockNow()), [inputs, now]);
}

export function useAccountBalance(accountId: string | undefined, now?: number): number {
  const balances = useAccountBalances(now);
  return accountId ? (balances.get(accountId) ?? 0) : 0;
}

export function useMoneySummary(now?: number): MoneySummary {
  const inputs = useBalanceInputs();
  return useMemo(() => moneySummary(inputs, now ?? clockNow()), [inputs, now]);
}

export function useTotalAvailable(now?: number): number {
  return useMoneySummary(now).available;
}

export function useNetWorth(now?: number): number {
  return useMoneySummary(now).netWorth;
}

export function useGoalsHeld(): number {
  const goals = useGoalsStore((s) => s.goals);
  const goalEntries = useGoalsStore((s) => s.entries);
  return useMemo(() => goalsHeld({ goals, goalEntries }), [goals, goalEntries]);
}

export function useGoalEntries(goalId: string | undefined) {
  const entries = useGoalsStore((s) => s.entries);
  return useMemo(
    () => (goalId ? (entriesByGoal(entries).get(goalId) ?? []) : []),
    [entries, goalId],
  );
}

export function useGoalProgress(
  goalId: string | undefined,
  now?: number,
): GoalProgress | undefined {
  const goal = useGoalsStore((s) => s.goals.find((g) => g.id === goalId));
  const entries = useGoalEntries(goalId);
  return useMemo(
    () => (goal ? goalProgressOf(goal, entries, now ?? clockNow()) : undefined),
    [goal, entries, now],
  );
}

export function useGoalHeld(goalId: string | undefined): number {
  const entries = useGoalEntries(goalId);
  return useMemo(() => goalHeld(entries), [entries]);
}
