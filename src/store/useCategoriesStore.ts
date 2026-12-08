import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useLanguage } from '../i18n';
import type { IconName } from '../components/icons';
import {
  addCustomCategory,
  CategoryMutation,
  CustomCategory,
  removeCustomCategory,
  resolveCategory,
  sanitizeCustomCategories,
  updateCustomCategory,
} from '../lib/categories';
import { useResolvedTheme } from '../theme/useTheme';

interface CategoryInput {
  name: string;
  icon: IconName;
  color: string;
}

interface CategoriesState {
  customs: CustomCategory[];
  hydrated: boolean;
  addCategory: (input: CategoryInput) => CategoryMutation;
  updateCategory: (id: string, patch: Partial<CategoryInput>) => CategoryMutation;
  deleteCategory: (id: string) => void;
  replaceAll: (data: unknown) => void;
}

export const useCategoriesStore = create<CategoriesState>()(
  persist(
    (set, get) => ({
      customs: [],
      hydrated: false,
      addCategory: (input) => {
        const result = addCustomCategory(get().customs, input);
        if (result.ok) set({ customs: result.customs });
        return result;
      },
      updateCategory: (id, patch) => {
        const result = updateCustomCategory(get().customs, id, patch);
        if (result.ok) set({ customs: result.customs });
        return result;
      },
      deleteCategory: (id) => set({ customs: removeCustomCategory(get().customs, id) }),
      replaceAll: (data) => set({ customs: sanitizeCustomCategories(data) }),
    }),
    {
      name: 'tabkeep-categories',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ customs: state.customs }),
      merge: (persisted, current) => ({
        ...current,
        customs: sanitizeCustomCategories((persisted as { customs?: unknown } | undefined)?.customs),
      }),
    },
  ),
);

if (useCategoriesStore.persist.hasHydrated()) {
  useCategoriesStore.setState({ hydrated: true });
} else {
  useCategoriesStore.persist.onFinishHydration(() => useCategoriesStore.setState({ hydrated: true }));
}

export function useCustomCategories(): CustomCategory[] {
  return useCategoriesStore((s) => s.customs);
}

export function useCategoryResolver() {
  const customs = useCategoriesStore((s) => s.customs);
  const light = useResolvedTheme() === 'light';
  const language = useLanguage();
  return useCallback(
    (name: string) => resolveCategory(name, customs, light, language),
    [customs, light, language],
  );
}
