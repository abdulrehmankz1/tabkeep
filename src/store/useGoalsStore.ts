import { create } from 'zustand';
import {
  addGoalEntry,
  createGoal,
  deleteGoalEntry,
  updateGoalEntry,
  type GoalEntryPatch,
  fetchAllGoals,
  GoalPatch,
  markGoalBought,
  MarkBoughtInput,
  MarkBoughtResult,
  moveGoalToBin,
  NewGoalEntryInput,
  NewGoalInput,
  permanentlyDeleteGoal,
  purgeExpiredGoals,
  restoreGoal as restoreGoalInDb,
  restoreGoalEntry,
  permanentlyDeleteGoalEntry,
  setGoalStatus,
  undoGoalBought,
  updateGoal as updateGoalInDb,
} from '../db/repositories/goals';
import { t } from '../i18n';
import type { GoalEntryItem, GoalItem } from '../lib/goalProgress';
import { showActionError } from '../lib/saveError';
import { refreshPeopleForExpenses } from './expensePayerRefresh';
import { useAccountsStore } from './useAccountsStore';
import { useExpensesStore } from './useExpensesStore';
import { showUndo } from './useSnackbarStore';

interface GoalsState {
  goals: GoalItem[];
  entries: GoalEntryItem[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  reload: () => Promise<void>;
  addGoal: (input: NewGoalInput) => Promise<string>;
  updateGoal: (id: string, patch: GoalPatch) => Promise<void>;
  setStatus: (id: string, status: 'active' | 'archived') => Promise<void>;
  addEntry: (goalId: string, input: NewGoalEntryInput) => Promise<string>;
  deleteEntry: (entryId: string) => Promise<void>;
  updateEntry: (entryId: string, patch: GoalEntryPatch) => Promise<void>;
  restoreEntry: (entryId: string) => Promise<void>;
  permanentlyDeleteEntry: (entryId: string) => Promise<void>;
  markBought: (goalId: string, input: MarkBoughtInput) => Promise<MarkBoughtResult>;
  undoBought: (goalId: string, expenseId?: string) => Promise<void>;
  moveToBin: (id: string) => Promise<void>;
  restoreGoal: (id: string) => Promise<void>;
  permanentlyDelete: (id: string) => Promise<void>;
}

export const useGoalsStore = create<GoalsState>((set, get) => ({
  goals: [],
  entries: [],
  hydrated: false,
  hydrate: async () => {
    try {
      try {
        await purgeExpiredGoals();
      } catch (error) {
        console.warn('[goals] purge expired failed', error);
      }
      await get().reload();
    } catch (error) {
      console.warn('[goals] hydrate failed', error);
    } finally {
      set({ hydrated: true });
    }
  },
  reload: async () => {
    const { goals, entries } = await fetchAllGoals();
    set({ goals, entries });
  },
  addGoal: async (input) => {
    const goal = await createGoal(input);
    set((s) => ({ goals: [goal, ...s.goals] }));
    return goal.id;
  },
  updateGoal: async (id, patch) => {
    const updated = await updateGoalInDb(id, patch);
    set((s) => ({ goals: s.goals.map((g) => (g.id === id ? updated : g)) }));
  },
  setStatus: async (id, status) => {
    const updated = await setGoalStatus(id, status);
    set((s) => ({ goals: s.goals.map((g) => (g.id === id ? updated : g)) }));
  },
  addEntry: async (goalId, input) => {
    const entry = await addGoalEntry(goalId, input);
    set((s) => ({ entries: [entry, ...s.entries] }));
    return entry.id;
  },
  updateEntry: async (entryId, patch) => {
    await updateGoalEntry(entryId, patch);
    await get().reload();
  },
  deleteEntry: async (entryId) => {
    await deleteGoalEntry(entryId);
    await get().reload();
  },
  permanentlyDeleteEntry: async (entryId) => {
    await permanentlyDeleteGoalEntry(entryId);
    await get().reload();
  },
  restoreEntry: async (entryId) => {
    await restoreGoalEntry(entryId);
    await get().reload();
  },
  markBought: async (goalId, input) => {
    const result = await markGoalBought(goalId, input);
    await Promise.all([
      get().reload(),
      useExpensesStore.getState().hydrate(),
      useAccountsStore.getState().reload(),
    ]);
    return result;
  },
  undoBought: async (goalId, expenseId) => {
    const expenseIds = [
      expenseId,
      ...get()
        .entries.filter((e) => e.goalId === goalId)
        .map((e) => e.expenseId),
    ].filter((id): id is string => !!id);
    await undoGoalBought(goalId, expenseId);
    await Promise.all([
      get().reload(),
      useExpensesStore.getState().hydrate(),
      useAccountsStore.getState().reload(),
      refreshPeopleForExpenses(expenseIds),
    ]);
  },
  moveToBin: async (id) => {
    await moveGoalToBin(id);
    await get().reload();
  },
  restoreGoal: async (id) => {
    await restoreGoalInDb(id);
    await get().reload();
  },
  permanentlyDelete: async (id) => {
    await permanentlyDeleteGoal(id);
    await get().reload();
  },
}));

export async function deleteGoalWithUndo(id: string): Promise<boolean> {
  try {
    await useGoalsStore.getState().moveToBin(id);
    showUndo(t('goals.snackbar.deleted'), () => useGoalsStore.getState().restoreGoal(id));
    return true;
  } catch (error) {
    showActionError(t('goals.error.delete'), error);
    return false;
  }
}

export async function deleteGoalEntryWithUndo(entryId: string): Promise<boolean> {
  try {
    await useGoalsStore.getState().deleteEntry(entryId);
    showUndo(t('goals.snackbar.entryDeleted'), () =>
      useGoalsStore.getState().restoreEntry(entryId),
    );
    return true;
  } catch (error) {
    showActionError(t('goals.error.entryDelete'), error);
    return false;
  }
}

export async function markGoalBoughtWithUndo(
  goalId: string,
  input: MarkBoughtInput,
): Promise<MarkBoughtResult | null> {
  try {
    const result = await useGoalsStore.getState().markBought(goalId, input);
    showUndo(t('goals.snackbar.bought'), () =>
      useGoalsStore.getState().undoBought(goalId, result.expenseId),
    );
    return result;
  } catch (error) {
    showActionError(t('goals.error.bought'), error);
    return null;
  }
}
