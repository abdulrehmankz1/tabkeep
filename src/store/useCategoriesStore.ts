import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useLanguage } from '../i18n';
import type { IconName } from '../components/icons';
import {
  addCustomCategory,
  CATEGORY_DEFAULTS_VERSION,
  categoryKey,
  CategoryMutation,
  CustomCategory,
  DEFAULT_CATEGORIES,
  MAX_CUSTOM_CATEGORIES,
  removeCustomCategory,
  resolveCategory,
  sanitizeCustomCategories,
  seedDefaultCategories,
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
  defaultsVersion: number;
  hydrated: boolean;
  addCategory: (input: CategoryInput) => CategoryMutation;
  updateCategory: (id: string, patch: Partial<CategoryInput>) => CategoryMutation;
  deleteCategory: (id: string) => void;
  restoreCategory: (category: CustomCategory, index: number) => void;
  replaceAll: (data: unknown, seeded?: boolean) => void;
}

export function migrateCategories(persisted: unknown): { customs: CustomCategory[]; defaultsVersion: number } {
  const p = (persisted ?? {}) as { customs?: unknown; defaultsVersion?: unknown };
  const customs = sanitizeCustomCategories(p.customs);
  const version = typeof p.defaultsVersion === 'number' ? p.defaultsVersion : 0;
  if (version >= CATEGORY_DEFAULTS_VERSION) return { customs, defaultsVersion: version };
  const seeded = version >= 1 ? customs : seedDefaultCategories(customs);
  return {
    customs: seeded.map((c) => {
      if (version < 2 && c.builtin === 'Food' && c.icon === 'coffee') return { ...c, icon: 'utensils' as const };
      if (c.builtin === 'Other' && c.icon === 'zap') return { ...c, icon: 'tag' as const };
      return c;
    }),
    defaultsVersion: CATEGORY_DEFAULTS_VERSION,
  };
}

export const useCategoriesStore = create<CategoriesState>()(
  persist(
    (set, get) => ({
      customs: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      defaultsVersion: CATEGORY_DEFAULTS_VERSION,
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
      restoreCategory: (category, index) => {
        const customs = get().customs;
        if (customs.some((c) => c.id === category.id)) return;
        const key = categoryKey(category.name);
        if (customs.some((c) => categoryKey(c.name) === key)) return;
        if (customs.length >= MAX_CUSTOM_CATEGORIES) return;
        const next = [...customs];
        next.splice(Math.max(0, Math.min(index, next.length)), 0, { ...category });
        set({ customs: next });
      },
      replaceAll: (data, seeded = true) => {
        const customs = sanitizeCustomCategories(data);
        set({ customs: seeded ? customs : seedDefaultCategories(customs), defaultsVersion: CATEGORY_DEFAULTS_VERSION });
      },
    }),
    {
      name: 'tabkeep-categories',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ customs: state.customs, defaultsVersion: state.defaultsVersion }),
      merge: (persisted, current) => (persisted ? { ...current, ...migrateCategories(persisted) } : current),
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
