import { useState } from 'react';
import {
  type AccountItem,
  defaultAccountId,
  type ExpenseLink,
  type TransferItem,
} from '../../lib/accountBalance';
import { movementFromTransfer } from '../../lib/entryMovement';
import { lastUsedAccountId, usableOr } from '../../lib/incomeForm';
import { useEntryAccountId } from '../../store/entryAccounts';
import { useAccountsStore } from '../../store/useAccountsStore';
import { useExpensesStore } from '../../store/useExpensesStore';
import { useIncomeStore } from '../../store/useIncomeStore';

export interface EntryAccountChoice {
  available: boolean;
  accountId: string | null | undefined;
  savedValue: string | null | undefined;
  choose: (accountId: string | null) => void;
}

function movementUses(transfers: readonly TransferItem[]): ExpenseLink[] {
  return transfers.flatMap((transfer) => {
    const movement = transfer.deletedAt ? undefined : movementFromTransfer(transfer);
    if (!movement) return [];
    const { entryId, accountId } = movement;
    return [{ expenseId: entryId, accountId, createdAt: transfer.createdAt }];
  });
}

function suggestedAccountId(): string | undefined {
  const { accounts, links, transfers } = useAccountsStore.getState();
  const lastUsed = lastUsedAccountId(accounts, useIncomeStore.getState().incomes, [
    ...links.values(),
    ...movementUses(transfers),
  ]);
  return usableOr(accounts, lastUsed, undefined);
}

function startedBy(
  accounts: readonly AccountItem[],
  accountId: string | undefined,
  at: number,
): string | undefined {
  const account = accounts.find((a) => a.id === accountId);
  return account && at >= account.balanceStartAt ? account.id : undefined;
}

export function useEntryAccountChoice(
  entryId: string | undefined,
  date: Date,
): EntryAccountChoice {
  const storedId = useEntryAccountId(entryId);
  const defaultId = useAccountsStore((s) =>
    usableOr(s.accounts, defaultAccountId(s.accounts), undefined),
  );
  const isExpense = useExpensesStore((s) => !!entryId && s.expenses.some((e) => e.id === entryId));
  const [suggestedId] = useState(suggestedAccountId);
  const preselectedId = useAccountsStore((s) =>
    startedBy(s.accounts, suggestedId ?? defaultId, date.getTime()),
  );
  const [choice, choose] = useState<string | null>();

  if (!entryId) {
    const accountId = choice === undefined ? preselectedId : choice;
    return { available: true, accountId, savedValue: accountId, choose };
  }
  const changed = !isExpense && choice !== undefined && choice !== (storedId ?? null);
  return {
    available: !isExpense,
    accountId: choice === undefined ? storedId : choice,
    savedValue: changed ? choice : undefined,
    choose,
  };
}
