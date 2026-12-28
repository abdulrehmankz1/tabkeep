import { create } from 'zustand';
import {
  createIncome,
  fetchAllIncomes,
  moveIncomeToBin,
  NewIncomeInput,
  permanentlyDeleteIncome,
  purgeExpiredIncomes,
  renameIncomeCategory,
  restoreIncome as restoreIncomeInDb,
  updateIncome as updateIncomeInDb,
  UpdateIncomeInput,
} from '../db/repositories/incomes';
import { t } from '../i18n';
import { type IncomeItem, sortIncomesNewestFirst } from '../lib/incomeTotals';
import { showActionError } from '../lib/saveError';
import { showUndo } from './useSnackbarStore';

interface IncomeState {
  incomes: IncomeItem[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addIncome: (input: NewIncomeInput) => Promise<string>;
  updateIncome: (id: string, input: UpdateIncomeInput) => Promise<void>;
  moveToBin: (id: string) => Promise<void>;
  restoreIncome: (id: string) => Promise<void>;
  permanentlyDelete: (id: string) => Promise<void>;
  renameCategory: (from: string, to: string) => Promise<void>;
}

export const useIncomeStore = create<IncomeState>((set, get) => ({
  incomes: [],
  hydrated: false,
  hydrate: async () => {
    try {
      try {
        await purgeExpiredIncomes();
      } catch (error) {
        console.warn('[income] purge expired failed', error);
      }
      set({ incomes: await fetchAllIncomes() });
    } catch (error) {
      console.warn('[income] hydrate failed', error);
    } finally {
      set({ hydrated: true });
    }
  },
  addIncome: async (input) => {
    const income = await createIncome(input);
    set((s) => ({
      incomes: sortIncomesNewestFirst([income, ...s.incomes.filter((i) => i.id !== income.id)]),
    }));
    return income.id;
  },
  updateIncome: async (id, input) => {
    const updated = await updateIncomeInDb(id, input);
    set((s) => ({
      incomes: sortIncomesNewestFirst(s.incomes.map((i) => (i.id === id ? updated : i))),
    }));
  },
  moveToBin: async (id) => {
    if (get().incomes.find((i) => i.id === id)?.deletedAt) return;
    await moveIncomeToBin(id);
    const now = Date.now();
    set((s) => ({ incomes: s.incomes.map((i) => (i.id === id ? { ...i, deletedAt: now } : i)) }));
  },
  restoreIncome: async (id) => {
    await restoreIncomeInDb(id);
    set((s) => ({
      incomes: s.incomes.map((i) => (i.id === id ? { ...i, deletedAt: undefined } : i)),
    }));
  },
  permanentlyDelete: async (id) => {
    await permanentlyDeleteIncome(id);
    set((s) => ({ incomes: s.incomes.filter((i) => i.id !== id) }));
  },
  renameCategory: async (from, to) => {
    await renameIncomeCategory(from, to);
    set((s) => ({
      incomes: s.incomes.map((i) => (i.category === from ? { ...i, category: to } : i)),
    }));
  },
}));

export async function deleteIncomeWithUndo(id: string): Promise<boolean> {
  try {
    await useIncomeStore.getState().moveToBin(id);
    showUndo(t('income.snackbar.deleted'), () => useIncomeStore.getState().restoreIncome(id));
    return true;
  } catch (error) {
    showActionError(t('income.error.delete'), error);
    return false;
  }
}
