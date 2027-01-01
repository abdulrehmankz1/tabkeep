import type { RawExpenseLinkRecord } from '../db/repositories/accounts';
import type { RawExpenseRecord } from '../db/repositories/expenses';
import type {
  RawEntryRecord,
  RawPersonRecord,
  RawPersonRecordWithIds,
  RestorableEntryRecord,
  RestorablePersonRecord,
  WithId,
} from '../db/repositories/people';
import type { ExpenseLink } from './accountBalance';
import {
  DELETED_PERSON_ID,
  payerLedgerFields,
  payerPersonId,
  personPayerRef,
} from './expensePayer';

export type BackupExpenseRecord = RawExpenseRecord & {
  accountId?: string;
  accountLinkedAt?: number;
  paidByPerson?: number;
  paidByDeletedPerson?: boolean;
};
export type BackupEntryRecord = RawEntryRecord & { expenseIndex?: number; accountId?: string };
export type BackupPersonRecord = Omit<RawPersonRecord, 'entries'> & {
  entries: BackupEntryRecord[];
};

type PayerPayload = { expenses: BackupExpenseRecord[]; people: BackupPersonRecord[] };
type NewIds = readonly (string | undefined)[];

const indexById = (records: readonly { id: string }[]) =>
  new Map(records.map((r, i) => [r.id, i]));

const isIndexOf = (value: unknown, list: readonly unknown[]): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < list.length;

export function packPayers(
  expenses: readonly WithId<RawExpenseRecord>[],
  people: readonly RawPersonRecordWithIds[],
  links: readonly ExpenseLink[],
): PayerPayload {
  const linkByExpense = new Map(links.map((l) => [l.expenseId, l]));
  const personIndexes = indexById(people);
  const expenseIndexes = indexById(expenses);

  const packedExpenses = expenses.map(({ id, ...raw }): BackupExpenseRecord => {
    const link = linkByExpense.get(id);
    if (!link) return raw;
    const personId = payerPersonId(link.accountId);
    if (!personId) return { ...raw, accountId: link.accountId, accountLinkedAt: link.createdAt };
    const paidByPerson = personIndexes.get(personId);
    return {
      ...raw,
      ...(paidByPerson === undefined ? { paidByDeletedPerson: true } : { paidByPerson }),
      accountLinkedAt: link.createdAt,
    };
  });

  const packedPeople = people.map(({ id: _personId, entries, ...person }, personIndex) => ({
    ...person,
    entries: entries.map(({ id, ...entry }): BackupEntryRecord => {
      const expenseIndex = expenseIndexes.get(id);
      return expenseIndex !== undefined && packedExpenses[expenseIndex].paidByPerson === personIndex
        ? { ...entry, expenseIndex }
        : { id, ...entry };
    }),
  }));

  return { expenses: packedExpenses, people: packedPeople };
}

function derivedEntry(
  expense: BackupExpenseRecord,
  id: string,
  createdAt: string,
): RestorableEntryRecord {
  const fields = payerLedgerFields({
    amount: expense.amount,
    note: expense.note,
    occurredAt: new Date(expense.occurredAt),
  });
  return { ...fields, id, occurredAt: fields.occurredAt.toISOString(), createdAt };
}

function plainEntry(entry: BackupEntryRecord): RestorableEntryRecord {
  return {
    ...(entry.id ? { id: entry.id } : {}),
    amount: entry.amount,
    direction: entry.direction,
    note: entry.note,
    occurredAt: entry.occurredAt,
    createdAt: entry.createdAt,
    ...(typeof entry.accountId === 'string' ? { accountId: entry.accountId } : {}),
  };
}

export function peopleForRestore(
  payload: PayerPayload,
  newExpenseIds: NewIds,
): RestorablePersonRecord[] {
  const owed = new Map<number, string>();
  payload.expenses.forEach((expense, i) => {
    const id = newExpenseIds[i];
    if (id && !expense.deletedAt && isIndexOf(expense.paidByPerson, payload.people))
      owed.set(i, id);
  });

  const people = payload.people.map((person, personIndex) => ({
    ...person,
    entries: person.entries.map((entry) => {
      const index = entry.expenseIndex;
      if (!isIndexOf(index, payload.expenses)) return plainEntry(entry);
      const expense = payload.expenses[index];
      const id = owed.get(index);
      if (!id || expense.paidByPerson !== personIndex) return plainEntry(entry);
      owed.delete(index);
      return derivedEntry(expense, id, entry.createdAt);
    }),
  }));

  for (const [index, id] of owed) {
    const expense = payload.expenses[index];
    people[expense.paidByPerson as number].entries.push(
      derivedEntry(expense, id, expense.createdAt),
    );
  }
  return people;
}

export function linkedAtForRestore(expense: BackupExpenseRecord, fallbackTime: number): number {
  const linkedAt = expense.accountLinkedAt;
  return typeof linkedAt === 'number' && Number.isSafeInteger(linkedAt) && linkedAt >= 0
    ? linkedAt
    : fallbackTime;
}

function restoredPersonId(
  expense: BackupExpenseRecord,
  people: readonly unknown[],
  newPersonIds: NewIds,
): string | undefined {
  if (isIndexOf(expense.paidByPerson, people)) return newPersonIds[expense.paidByPerson];
  return expense.paidByDeletedPerson === true ? DELETED_PERSON_ID : undefined;
}

export function payerLinksForRestore(
  payload: PayerPayload,
  newExpenseIds: NewIds,
  newPersonIds: NewIds,
  fallbackTime: number = Date.now(),
): RawExpenseLinkRecord[] {
  return payload.expenses.flatMap((expense, i) => {
    const expenseId = newExpenseIds[i];
    const personId = restoredPersonId(expense, payload.people, newPersonIds);
    if (!expenseId || !personId) return [];
    const createdAt = linkedAtForRestore(expense, fallbackTime);
    return [{ expenseId, accountId: personPayerRef(personId), createdAt }];
  });
}
