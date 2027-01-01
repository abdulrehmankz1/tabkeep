import { payerPersonId } from '../lib/expensePayer';
import { usePeopleStore } from './usePeopleStore';

function involvesPerson(
  expenseIds: readonly string[],
  payerRefs: readonly (string | undefined)[],
): boolean {
  if (payerRefs.some((ref) => payerPersonId(ref) !== undefined)) return true;
  const ids = new Set(expenseIds);
  return usePeopleStore.getState().people.some((p) => p.entries.some((e) => ids.has(e.id)));
}

export async function refreshPeopleForExpenses(
  expenseIds: readonly string[],
  payerRefs: readonly (string | undefined)[] = [],
): Promise<void> {
  if (!involvesPerson(expenseIds, payerRefs)) return;
  try {
    await usePeopleStore.getState().reload();
  } catch (error) {
    console.warn('[people] refresh failed', error);
  }
}
