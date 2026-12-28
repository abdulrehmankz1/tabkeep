import { t } from '../../i18n';
import { isUsableAccount } from '../../lib/accountBalance';
import { safePush } from '../../lib/navGuard';
import { useAccountsStore } from '../../store/useAccountsStore';
import { useDialogStore } from '../../store/useDialogStore';

export function openTransfer(fromId?: string): boolean {
  const usable = useAccountsStore.getState().accounts.filter(isUsableAccount);
  if (usable.length >= 2) {
    safePush(fromId ? `/transfer?from=${encodeURIComponent(fromId)}` : '/transfer');
    return true;
  }
  useDialogStore.getState().show({
    title: t('accounts.needTwo.title'),
    message: t('accounts.needTwo.body'),
    confirmText: t('accounts.list.add'),
    onConfirm: () => safePush('/add-account'),
  });
  return false;
}
