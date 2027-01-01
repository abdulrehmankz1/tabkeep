import { useMemo } from 'react';
import { useT } from '../../i18n';
import { movementFromTransfer } from '../../lib/entryMovement';
import { useAccountsStore } from '../../store/useAccountsStore';

export function useEntryAccountNames(): ReadonlyMap<string, string> {
  const t = useT();
  const accounts = useAccountsStore((s) => s.accounts);
  const transfers = useAccountsStore((s) => s.transfers);
  return useMemo(() => {
    const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
    const names = new Map<string, string>();
    for (const transfer of transfers) {
      const movement = transfer.deletedAt ? undefined : movementFromTransfer(transfer);
      if (!movement) continue;
      names.set(
        movement.entryId,
        accountNames.get(movement.accountId) ?? t('accounts.activity.deletedAccount'),
      );
    }
    return names;
  }, [accounts, transfers, t]);
}
