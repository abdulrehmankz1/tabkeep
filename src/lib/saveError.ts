import { t } from '../i18n';
import { useDialogStore } from '../store/useDialogStore';

export function showSaveError(what: string, error: unknown) {
  console.error(`[save] ${what} failed`, error);
  const detail = error instanceof Error ? error.message : String(error);
  useDialogStore.getState().show({
    title: t('common.couldntSave', { what }),
    message: `${t('common.tryAgain')}\n\n${detail}`,
    confirmText: t('common.ok'),
    onConfirm: () => {},
  });
}

export function showActionError(title: string, error: unknown) {
  console.error(`[action] ${title}`, error);
  const detail = error instanceof Error ? error.message : String(error);
  setTimeout(() => {
    useDialogStore.getState().show({
      title,
      message: `${t('common.tryAgain')}\n\n${detail}`,
      confirmText: t('common.ok'),
      onConfirm: () => {},
    });
  }, 0);
}
