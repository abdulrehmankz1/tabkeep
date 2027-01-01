import type { ExpenseLink } from '../../lib/accountBalance';
import { payerPersonId } from '../../lib/expensePayer';

interface ExpenseRef {
  id: string;
  note: string;
  deletedAt?: number;
}

export function findLinkedExpense<T extends ExpenseRef>(
  entryId: string,
  personId: string,
  links: ReadonlyMap<string, ExpenseLink>,
  expenses: readonly T[],
): T | undefined {
  if (payerPersonId(links.get(entryId)?.accountId) !== personId) return undefined;
  return expenses.find((e) => e.id === entryId && !e.deletedAt);
}

export function buildExpenseEditRoute(expenseId: string): string {
  return `/add-expense?id=${encodeURIComponent(expenseId)}`;
}
