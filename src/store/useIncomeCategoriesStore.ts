import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { IconName } from '../components/icons';
import { useLanguage } from '../i18n';
import type { CategoryMutation, CustomCategory } from '../lib/categories';
import {
  addIncomeCategory,
  allIncomeCategories,
  removeIncomeCategory,
  resolveIncomeCategory,
  sanitizeIncomeCategories,
  updateIncomeCategory,
} from '../lib/incomeCategories';
import { useResolvedTheme } from '../theme/useTheme';

interface IncomeCategoryInput {
  name: string;
  icon: IconName;
  color: string;
}

interface IncomeCategoriesState {
  customs: CustomCategory[];
  addCategory: (input: IncomeCategoryInput) => CategoryMutation;
  updateCategory: (id: string, patch: Partial<IncomeCategoryInput>) => CategoryMutation;
  deleteCategory: (id: string) => void;
  replaceAll: (data: unknown) => void;
}

export const useIncomeCategoriesStore = create<IncomeCategoriesState>()(
  persist(
    (set, get) => ({
      customs: [],
      addCategory: (input) => {
        const result = addIncomeCategory(get().customs, input);
        if (result.ok) set({ customs: result.customs });
        return result;
      },
      updateCategory: (id, patch) => {
        const result = updateIncomeCategory(get().customs, id, patch);
        if (result.ok) set({ customs: result.customs });
        return result;
      },
      deleteCategory: (id) => set({ customs: removeIncomeCategory(get().customs, id) }),
      replaceAll: (data) => set({ customs: sanitizeIncomeCategories(data) }),
    }),
    {
      name: 'tabkeep-income-categories',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ customs: state.customs }),
      merge: (persisted, current) => ({
        ...current,
        customs: sanitizeIncomeCategories(
          (persisted as { customs?: unknown } | undefined)?.customs,
        ),
      }),
    },
  ),
);

export function useIncomeCategories(): CustomCategory[] {
  const customs = useIncomeCategoriesStore((s) => s.customs);
  return allIncomeCategories(customs);
}

export function useIncomeCategoryResolver() {
  const customs = useIncomeCategoriesStore((s) => s.customs);
  const light = useResolvedTheme() === 'light';
  const language = useLanguage();
  return useCallback(
    (name: string) => resolveIncomeCategory(name, customs, light, language),
    [customs, light, language],
  );
}
