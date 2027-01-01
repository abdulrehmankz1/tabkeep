import { create } from 'zustand';
import {
  AccountPatch,
  clearExpenseAccount as clearExpenseAccountInDb,
  createAccount,
  createTransfer,
  ensureDefaultAccount,
  fetchAllAccounts,
  fetchAllExpenseLinks,
  fetchAllTransfers,
  moveAccountToBin,
  moveTransferToBin,
  NewAccountInput,
  NewTransferInput,
  permanentlyDeleteAccount,
  permanentlyDeleteTransfer,
  pruneOrphanExpenseLinks,
  purgeExpiredAccounts,
  restoreAccount as restoreAccountInDb,
  restoreTransfer as restoreTransferInDb,
  setAccountArchived,
  setDefaultAccount as setDefaultAccountInDb,
  setExpenseAccount as setExpenseAccountInDb,
  updateAccount as updateAccountInDb,
  updateTransfer as updateTransferInDb,
} from '../db/repositories/accounts';
import { t } from '../i18n';
import {
  type AccountItem,
  defaultAccountId,
  type ExpenseLink,
  isUsableAccount,
  sortAccounts,
  type TransferItem,
} from '../lib/accountBalance';
import { showActionError } from '../lib/saveError';
import { refreshPeopleForExpenses } from './expensePayerRefresh';
import { showUndo } from './useSnackbarStore';

interface AccountsState {
  accounts: AccountItem[];
  transfers: TransferItem[];
  links: Map<string, ExpenseLink>;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  reload: () => Promise<void>;
  addAccount: (input: NewAccountInput) => Promise<string>;
  updateAccount: (id: string, patch: AccountPatch) => Promise<void>;
  setDefaultAccount: (id: string) => Promise<void>;
  archiveAccount: (id: string) => Promise<void>;
  unarchiveAccount: (id: string) => Promise<void>;
  moveToBin: (id: string) => Promise<void>;
  restoreAccount: (id: string) => Promise<void>;
  permanentlyDelete: (id: string) => Promise<void>;
  addTransfer: (input: NewTransferInput) => Promise<string>;
  updateTransfer: (id: string, input: NewTransferInput) => Promise<void>;
  moveTransferToBin: (id: string) => Promise<void>;
  restoreTransfer: (id: string) => Promise<void>;
  permanentlyDeleteTransfer: (id: string) => Promise<void>;
  setExpenseAccount: (expenseId: string, payerRef: string) => Promise<void>;
  clearExpenseAccount: (expenseId: string) => Promise<void>;
}

const toMap = (links: ExpenseLink[]) => new Map(links.map((l) => [l.expenseId, l]));

export const useAccountsStore = create<AccountsState>((set, get) => ({
  accounts: [],
  transfers: [],
  links: new Map(),
  hydrated: false,
  hydrate: async () => {
    try {
      for (const step of [purgeExpiredAccounts, pruneOrphanExpenseLinks]) {
        try {
          await step();
        } catch (error) {
          console.warn('[accounts] cleanup failed', error);
        }
      }
      await ensureDefaultAccount();
      await get().reload();
    } catch (error) {
      console.warn('[accounts] hydrate failed', error);
    } finally {
      set({ hydrated: true });
    }
  },
  reload: async () => {
    const [accounts, transfers, links] = await Promise.all([
      fetchAllAccounts(),
      fetchAllTransfers(),
      fetchAllExpenseLinks(),
    ]);
    set({ accounts: sortAccounts(accounts), transfers, links: toMap(links) });
  },
  addAccount: async (input) => {
    const account = await createAccount(input);
    await get().reload();
    return account.id;
  },
  updateAccount: async (id, patch) => {
    await updateAccountInDb(id, patch);
    await get().reload();
  },
  setDefaultAccount: async (id) => {
    await setDefaultAccountInDb(id);
    await get().reload();
  },
  archiveAccount: async (id) => {
    await setAccountArchived(id, true);
    await get().reload();
  },
  unarchiveAccount: async (id) => {
    await setAccountArchived(id, false);
    await get().reload();
  },
  moveToBin: async (id) => {
    await moveAccountToBin(id);
    await get().reload();
  },
  restoreAccount: async (id) => {
    await restoreAccountInDb(id);
    await get().reload();
  },
  permanentlyDelete: async (id) => {
    await permanentlyDeleteAccount(id);
    await get().reload();
  },
  addTransfer: async (input) => {
    const transfer = await createTransfer(input);
    set((s) => ({ transfers: [transfer, ...s.transfers] }));
    return transfer.id;
  },
  updateTransfer: async (id, input) => {
    const updated = await updateTransferInDb(id, input);
    set((s) => ({ transfers: s.transfers.map((x) => (x.id === id ? updated : x)) }));
  },
  moveTransferToBin: async (id) => {
    await moveTransferToBin(id);
    const now = Date.now();
    set((s) => ({
      transfers: s.transfers.map((x) =>
        x.id === id ? { ...x, deletedAt: x.deletedAt ?? now } : x,
      ),
    }));
  },
  restoreTransfer: async (id) => {
    await restoreTransferInDb(id);
    set((s) => ({
      transfers: s.transfers.map((x) => (x.id === id ? { ...x, deletedAt: undefined } : x)),
    }));
  },
  permanentlyDeleteTransfer: async (id) => {
    await permanentlyDeleteTransfer(id);
    set((s) => ({ transfers: s.transfers.filter((x) => x.id !== id) }));
  },
  setExpenseAccount: async (expenseId, payerRef) => {
    const previous = get().links.get(expenseId)?.accountId;
    const link = await setExpenseAccountInDb(expenseId, payerRef);
    set((s) => ({ links: new Map(s.links).set(expenseId, link) }));
    await refreshPeopleForExpenses([expenseId], [previous, payerRef]);
  },
  clearExpenseAccount: async (expenseId) => {
    const previous = get().links.get(expenseId)?.accountId;
    await clearExpenseAccountInDb(expenseId);
    set((s) => {
      const links = new Map(s.links);
      links.delete(expenseId);
      return { links };
    });
    await refreshPeopleForExpenses([expenseId], [previous]);
  },
}));

export function getDefaultAccountId(): string | undefined {
  return defaultAccountId(useAccountsStore.getState().accounts);
}

export function useDefaultAccountId(): string | undefined {
  return useAccountsStore((s) => defaultAccountId(s.accounts));
}

export function useUsableAccounts(): AccountItem[] {
  const accounts = useAccountsStore((s) => s.accounts);
  return accounts.filter(isUsableAccount);
}

export function useAccount(id: string | undefined): AccountItem | undefined {
  return useAccountsStore((s) => (id ? s.accounts.find((a) => a.id === id) : undefined));
}

function wasDefault(id: string): boolean {
  return useAccountsStore.getState().accounts.some((a) => a.id === id && a.isDefault);
}

async function undoRetire(id: string, restoreDefault: boolean, restore: () => Promise<void>) {
  await restore();
  if (restoreDefault) await useAccountsStore.getState().setDefaultAccount(id);
}

export async function deleteAccountWithUndo(id: string): Promise<boolean> {
  try {
    const restoreDefault = wasDefault(id);
    await useAccountsStore.getState().moveToBin(id);
    showUndo(t('accounts.snackbar.deleted'), () =>
      undoRetire(id, restoreDefault, () => useAccountsStore.getState().restoreAccount(id)),
    );
    return true;
  } catch (error) {
    showActionError(t('accounts.error.delete'), error);
    return false;
  }
}

export async function archiveAccountWithUndo(id: string): Promise<boolean> {
  try {
    const restoreDefault = wasDefault(id);
    await useAccountsStore.getState().archiveAccount(id);
    showUndo(t('accounts.snackbar.archived'), () =>
      undoRetire(id, restoreDefault, () => useAccountsStore.getState().unarchiveAccount(id)),
    );
    return true;
  } catch (error) {
    showActionError(t('accounts.error.archive'), error);
    return false;
  }
}

export async function deleteTransferWithUndo(id: string): Promise<boolean> {
  try {
    await useAccountsStore.getState().moveTransferToBin(id);
    showUndo(t('accounts.snackbar.transferDeleted'), () =>
      useAccountsStore.getState().restoreTransfer(id),
    );
    return true;
  } catch (error) {
    showActionError(t('accounts.error.transferDelete'), error);
    return false;
  }
}
