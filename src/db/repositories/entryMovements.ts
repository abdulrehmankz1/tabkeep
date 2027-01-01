import type { Model } from '@nozbe/watermelondb';
import { movementFromTransfer, movementSides } from '../../lib/entryMovement';
import { payerPersonId } from '../../lib/expensePayer';
import { database } from '../index';
import Account from '../models/Account';
import Transaction from '../models/Transaction';
import Transfer from '../models/Transfer';
import { findAllPresent, findPresent } from './findPresent';
import { prepareRevive } from './revive';

export type MovementEntry = Pick<
  Transaction,
  'id' | 'personId' | 'amount' | 'direction' | 'note' | 'occurredAt' | 'createdAt'
>;

export interface MovementPlan {
  prepare: (entry: MovementEntry) => Model[];
  recreates: boolean;
}

export interface MovementCandidates {
  entryIds: readonly string[];
  deletedEntryIds: readonly string[];
}

const transfers = () => database.get<Transfer>('transfers');

export const findMovement = (entryId: string) => findPresent<Transfer>('transfers', entryId);

export function movementAccountId(record: Transfer | undefined): string | undefined {
  return record && record.deletedAt === undefined
    ? movementFromTransfer(record)?.accountId
    : undefined;
}

async function assertPickableAccount(accountId: string): Promise<void> {
  const account = await findPresent<Account>('accounts', accountId);
  if (!account) throw new Error('Account not found.');
  if (account.deletedAt !== undefined) throw new Error('Account is in the bin.');
  if (account.archived) throw new Error('Account is archived.');
}

async function assertNotFromExpense(entryId: string): Promise<void> {
  if (await findPresent('expenses', entryId))
    throw new Error('Entry of an expense cannot use an account.');
}

function recordedAccountId(record: Transfer, direction: MovementEntry['direction']) {
  const expected = direction === 'gave' ? record.fromAccountId : record.toAccountId;
  const other = direction === 'gave' ? record.toAccountId : record.fromAccountId;
  return [other, expected].find((id) => id && payerPersonId(id) === undefined);
}

function assign(record: Transfer, entry: MovementEntry, accountId: string) {
  Object.assign(record, movementSides(entry.direction, accountId, entry.personId));
  record.amount = entry.amount;
  record.note = entry.note;
  record.occurredAt = entry.occurredAt.getTime();
  record.deletedAt = undefined;
}

function matches(record: Transfer, entry: MovementEntry, accountId: string): boolean {
  const sides = movementSides(entry.direction, accountId, entry.personId);
  return (
    record.fromAccountId === sides.fromAccountId &&
    record.toAccountId === sides.toAccountId &&
    record.amount === entry.amount &&
    record.note === entry.note &&
    record.occurredAt === entry.occurredAt.getTime()
  );
}

const prepareClear = (record: Transfer) => record.prepareUpdate((t) => (t.deletedAt = Date.now()));

export function prepareNewMovement(entry: MovementEntry, accountId: string): Transfer {
  return transfers().prepareCreate((t) => {
    t._raw.id = entry.id;
    assign(t, entry, accountId);
    t.createdAt = entry.createdAt.getTime();
  });
}

export async function planNewMovement(accountId: string | null | undefined): Promise<MovementPlan> {
  if (accountId === undefined || accountId === null) return { prepare: () => [], recreates: false };
  await assertPickableAccount(accountId);
  return {
    prepare: (entry) => (entry.amount > 0 ? [prepareNewMovement(entry, accountId)] : []),
    recreates: false,
  };
}

export async function planMovementUpdate(
  entryId: string,
  choice: string | null | undefined,
): Promise<MovementPlan> {
  const record = await findMovement(entryId);
  const current = movementAccountId(record);
  const accountId = choice === undefined ? current : choice;
  if (accountId === undefined || accountId === null)
    return { prepare: () => (record && current ? [prepareClear(record)] : []), recreates: false };
  if (accountId !== current) {
    await assertNotFromExpense(entryId);
    await assertPickableAccount(accountId);
  }
  const deleted = record ? undefined : await findDeletedMovement(entryId);
  return {
    prepare: (entry) => {
      const write = (t: Transfer) => assign(t, entry, accountId);
      if (record) return [record.prepareUpdate(write)];
      return [deleted ? prepareRevive(deleted, write) : prepareNewMovement(entry, accountId)];
    },
    recreates: !record,
  };
}

export async function findDeletedMovement(entryId: string): Promise<Transfer | undefined> {
  const deletedIds = await database.adapter.getDeletedRecords('transfers');
  return deletedIds.includes(entryId) ? transfers().find(entryId) : undefined;
}

export async function reconcileEntryMovements({
  entryIds,
  deletedEntryIds,
}: MovementCandidates): Promise<void> {
  const ids = Array.from(new Set([...entryIds, ...deletedEntryIds]));
  if (ids.length === 0) return;
  await database.write(async () => {
    const records = await findAllPresent<Transfer>('transfers', ids);
    if (records.size === 0) return;
    const found = [...records.keys()];
    const entries = await findAllPresent<Transaction>('transactions', found);
    const expenses = await findAllPresent('expenses', found);
    const people = await findAllPresent(
      'people',
      [...records.values()].flatMap((r) => movementFromTransfer(r)?.personId ?? []),
    );
    const removed = new Set(deletedEntryIds);

    const ops = [...records.values()].flatMap((record): Model[] => {
      const entry = entries.get(record.id);
      if (!entry) {
        const personId = movementFromTransfer(record)?.personId;
        const personGone = personId !== undefined && !people.has(personId);
        return removed.has(record.id) && !personGone ? [record.prepareMarkAsDeleted()] : [];
      }
      if (expenses.has(record.id)) return [record.prepareMarkAsDeleted()];
      if (record.deletedAt !== undefined) return [];
      const accountId = recordedAccountId(record, entry.direction);
      if (!accountId || entry.amount <= 0) return [prepareClear(record)];
      return matches(record, entry, accountId)
        ? []
        : [record.prepareUpdate((t) => assign(t, entry, accountId))];
    });
    if (ops.length) await database.batch(ops);
  });
}
