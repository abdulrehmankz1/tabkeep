import { fetchAllTransfers } from '../db/repositories/accounts';
import { movementFromTransfer } from '../lib/entryMovement';
import { useAccountsStore } from './useAccountsStore';

export async function refreshEntryAccounts(): Promise<void> {
  try {
    useAccountsStore.setState({ transfers: await fetchAllTransfers() });
  } catch (error) {
    console.warn('[accounts] refresh transfers failed', error);
  }
}

export function useEntryAccountId(entryId: string | undefined): string | undefined {
  return useAccountsStore((s) => {
    const transfer = entryId
      ? s.transfers.find((x) => x.id === entryId && !x.deletedAt)
      : undefined;
    return transfer && movementFromTransfer(transfer)?.accountId;
  });
}
