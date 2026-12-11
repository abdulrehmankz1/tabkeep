import type { IconName } from '../components/icons';
import { t } from '../i18n';
import { CategoryMutation, CustomCategory, updateCustomCategory } from '../lib/categories';
import { showActionError } from '../lib/saveError';
import { useCategoriesStore } from './useCategoriesStore';
import { useDialogStore } from './useDialogStore';
import { useExpensesStore } from './useExpensesStore';
import { showUndo } from './useSnackbarStore';

interface CategoryInput {
  name: string;
  icon: IconName;
  color: string;
}

export async function saveCustomCategory(id: string | null, input: CategoryInput): Promise<CategoryMutation> {
  const store = useCategoriesStore.getState();
  if (id === null) return store.addCategory(input);
  const preview = updateCustomCategory(store.customs, id, input);
  if (!preview.ok) return preview;
  if (preview.renamedFrom !== undefined) {
    await useExpensesStore.getState().renameCategory(preview.renamedFrom, preview.category.name);
  }
  return useCategoriesStore.getState().updateCategory(id, input);
}

export function confirmDeleteCategory(category: CustomCategory, onDeleted?: () => void) {
  const used = useExpensesStore.getState().expenses.filter((e) => e.category === category.name).length;
  const kept =
    used === 0
      ? t('categories.delete.unused')
      : t('categories.delete.used', { count: used, name: category.name });
  useDialogStore.getState().show({
    title: t('categories.delete.title', { name: category.name }),
    message: t('categories.delete.message', { kept }),
    confirmText: t('categories.delete.confirm'),
    destructive: true,
    onConfirm: () => {
      try {
        const index = useCategoriesStore.getState().customs.findIndex((c) => c.id === category.id);
        const snapshot = { ...category };
        useCategoriesStore.getState().deleteCategory(category.id);
        onDeleted?.();
        showUndo(t('snackbar.categoryDeleted'), () =>
          useCategoriesStore.getState().restoreCategory(snapshot, index),
        );
      } catch (error) {
        showActionError(t('categories.delete.error'), error);
      }
    },
  });
}
