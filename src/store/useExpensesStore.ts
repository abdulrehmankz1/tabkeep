import { create } from 'zustand';
import { MockExpense } from '../data/mockExpenses';
import {
  createExpense,
  fetchAllExpenses,
  moveExpenseToBin,
  NewExpenseInput,
  permanentlyDeleteExpense,
  purgeExpiredExpenses,
  renameExpenseCategory,
  restoreExpense as restoreExpenseInDb,
  updateExpense as updateExpenseInDb,
  UpdateExpenseInput,
} from '../db/repositories/expenses';
import { t } from '../i18n';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { renameCategoryInExpenses, withCategoryMeta } from '../lib/categories';
import { showActionError } from '../lib/saveError';
import { refreshPeopleForExpenses } from './expensePayerRefresh';
import { useAccountsStore } from './useAccountsStore';
import { useCategoriesStore } from './useCategoriesStore';
import { useDialogStore } from './useDialogStore';
import { showUndo } from './useSnackbarStore';

interface ExpensesState {
  expenses: MockExpense[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addExpense: (input: NewExpenseInput) => Promise<string>;
  updateExpense: (id: string, input: UpdateExpenseInput) => Promise<void>;
  moveToBin: (id: string) => Promise<void>;
  restoreExpense: (id: string) => Promise<void>;
  permanentlyDelete: (id: string) => Promise<void>;
  purgeExpiredBinItems: () => Promise<void>;
  renameCategory: (from: string, to: string) => Promise<void>;
}

const customs = () => useCategoriesStore.getState().customs;
const withMeta = (expenses: MockExpense[]) => expenses.map((e) => withCategoryMeta(e, customs()));
const refreshPayer = (id: string) =>
  refreshPeopleForExpenses([id], [useAccountsStore.getState().links.get(id)?.accountId]);

export const useExpensesStore = create<ExpensesState>((set, get) => ({
  expenses: [],
  hydrated: false,
  hydrate: async () => {
    try {
      try {
        await purgeExpiredExpenses();
      } catch (error) {
        console.warn('[expenses] purge expired failed', error);
      }
      const expenses = await fetchAllExpenses();
      set({ expenses: withMeta(expenses) });
    } catch (error) {
      console.warn('[expenses] hydrate failed', error);
    } finally {
      set({ hydrated: true });
    }
  },
  addExpense: async (input) => {
    const expense = withCategoryMeta(await createExpense(input), customs());
    set((state) => ({
      expenses: [expense, ...state.expenses.filter((e) => e.id !== expense.id)],
    }));
    return expense.id;
  },
  updateExpense: async (id, input) => {
    const updated = withCategoryMeta(await updateExpenseInDb(id, input), customs());
    set((state) => ({
      expenses: state.expenses.map((e) => (e.id === id ? updated : e)),
    }));
    await refreshPayer(id);
  },
  moveToBin: async (id) => {
    const target = get().expenses.find((e) => e.id === id);
    if (target?.deletedAt) return;
    await moveExpenseToBin(id);
    set((state) => ({
      expenses: state.expenses.map((e) => (e.id === id ? { ...e, deletedAt: Date.now() } : e)),
    }));
    await refreshPayer(id);
  },
  restoreExpense: async (id) => {
    const target = get().expenses.find((e) => e.id === id);
    if (target && !target.deletedAt) return;
    await restoreExpenseInDb(id);
    set((state) => ({
      expenses: state.expenses.map((e) => (e.id === id ? { ...e, deletedAt: undefined } : e)),
    }));
    await refreshPayer(id);
  },
  permanentlyDelete: async (id) => {
    if (!get().expenses.some((e) => e.id === id)) return;
    await permanentlyDeleteExpense(id);
    set((state) => ({ expenses: state.expenses.filter((e) => e.id !== id) }));
    await refreshPayer(id);
  },
  purgeExpiredBinItems: async () => {
    const binnedIds = get().expenses.flatMap((e) => (e.deletedAt ? [e.id] : []));
    await purgeExpiredExpenses();
    const expenses = await fetchAllExpenses();
    set({ expenses: withMeta(expenses) });
    await refreshPeopleForExpenses(binnedIds);
  },
  renameCategory: async (from, to) => {
    await renameExpenseCategory(from, to);
    set((state) => ({ expenses: renameCategoryInExpenses(state.expenses, from, to) }));
  },
}));

useCategoriesStore.subscribe((state, previous) => {
  if (state.customs === previous.customs) return;
  useExpensesStore.setState((s) => {
    const next = s.expenses.map((e) => withCategoryMeta(e, state.customs));
    return next.some((e, i) => e !== s.expenses[i]) ? { expenses: next } : s;
  });
});

export function confirmMoveToBin(id: string, note: string, onDeleted?: () => void) {
  useDialogStore.getState().show({
    title: t('expenses.moveToBin.title'),
    message: t('expenses.moveToBin.message', { name: note, days: BIN_RETENTION_DAYS }),
    confirmText: t('expenses.moveToBin.confirm'),
    destructive: true,
    onConfirm: async () => {
      try {
        await useExpensesStore.getState().moveToBin(id);
        onDeleted?.();
        showUndo(t('snackbar.expenseBinned'), () => useExpensesStore.getState().restoreExpense(id));
      } catch (error) {
        showActionError(t('expenses.moveToBin.error'), error);
      }
    },
  });
}

export function confirmPermanentDelete(id: string, note: string, onDeleted?: () => void) {
  useDialogStore.getState().show({
    title: t('expenses.delete.title'),
    message: t('expenses.delete.message', { name: note }),
    confirmText: t('expenses.delete.confirm'),
    destructive: true,
    onConfirm: async () => {
      try {
        await useExpensesStore.getState().permanentlyDelete(id);
        onDeleted?.();
      } catch (error) {
        showActionError(t('expenses.delete.error'), error);
      }
    },
  });
}
