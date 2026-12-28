import { type AccountItem, isUsableAccount } from './accountBalance';
import { resolveAmount } from './amountExpression';
import { isoDateFor } from './dateGroup';

export type OpeningBalanceResult = { ok: true; paisas: number } | { ok: false; message: string };

export function openingBalanceFrom(expression: string): OpeningBalanceResult {
  const resolved = resolveAmount(expression);
  if (resolved.ok) return { ok: true, paisas: resolved.paisas };
  if (resolved.reason === 'empty' || resolved.reason === 'zero') return { ok: true, paisas: 0 };
  return { ok: false, message: resolved.message };
}

export function balanceStartFor(picked: Date, now: Date = new Date()): number {
  if (picked.getTime() >= now.getTime() || isoDateFor(picked) === isoDateFor(now)) {
    return now.getTime();
  }
  return new Date(picked.getFullYear(), picked.getMonth(), picked.getDate()).getTime();
}

export function canRetireAccount(
  account: Pick<AccountItem, 'id' | 'archived' | 'deletedAt'>,
  accounts: readonly AccountItem[],
): boolean {
  if (account.deletedAt) return false;
  if (account.archived) return true;
  return accounts.some((a) => a.id !== account.id && isUsableAccount(a));
}

export function exceedsBalance(amount: number, balance: number): boolean {
  return amount > 0 && amount > balance;
}

export function splitAccounts(accounts: readonly AccountItem[]): {
  active: AccountItem[];
  archived: AccountItem[];
} {
  const live = accounts.filter((a) => !a.deletedAt);
  return {
    active: live.filter((a) => !a.archived),
    archived: live.filter((a) => a.archived),
  };
}
