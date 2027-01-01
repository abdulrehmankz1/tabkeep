import type { Model } from '@nozbe/watermelondb';
import { movementFromTransfer, movementSides } from '../../lib/entryMovement';
import { payerPersonId } from '../../lib/expensePayer';
import { forgetTombstone, markRevived } from '../../lib/sync/tombstones';
import { database } from '../index';
import Account from '../models/Account';
import Transaction from '../models/Transaction';
import Transfer from '../models/Transfer';
import { findAllPresent, findPresent } from './findPresent';
import { claimAllColumns, findDeletedRecord, findDeletedRecords, planReuseId } from './revive';

export type MovementEntry = Pick<
  Transaction,
  'id' | 'personId' | 'amount' | 'direction' | 'note' | 'occurredAt' | 'createdAt'
>;

export interface MovementPlan {
  prepare: (entry: MovementEntry) => Model[];
  recreates: boolean;
}

export type PulledMovement = Pick<Transfer, 'id' | 'fromAccountId' | 'toAccountId' | 'deletedAt'>;

export interface MovementCandidates {
  entryIds: readonly string[];
  deletedEntryIds: readonly string[];
  returnedEntryIds: readonly string[];
  pulledMovements: readonly PulledMovement[];
}

const transfers = () => database.get<Transfer>('transfers');

export const findMovement = (entryId: string) => findPresent<Transfer>('transfers', entryId);

export function movementAccountId(record: PulledMovement | undefined): string | undefined {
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

function assignNew(record: Transfer, entry: MovementEntry, accountId: string) {
  assign(record, entry, accountId);
  record.createdAt = entry.createdAt.getTime();
}

const NO_MOVEMENT: MovementPlan = { prepare: () => [], recreates: false };

export async function planNewMovement(accountId: string | null | undefined): Promise<MovementPlan> {
  if (accountId === undefined || accountId === null) return NO_MOVEMENT;
  await assertPickableAccount(accountId);
  return {
    prepare: (entry) => {
      if (entry.amount <= 0) return [];
      return [
        transfers().prepareCreate((t) => {
          t._raw.id = entry.id;
          assignNew(t, entry, accountId);
        }),
      ];
    },
    recreates: false,
  };
}

async function planMovementRecreate(entryId: string, accountId: string): Promise<MovementPlan> {
  const prepareMovement = await planReuseId<Transfer>('transfers', entryId);
  return {
    prepare: (entry) =>
      entry.amount > 0 ? [prepareMovement((t) => assignNew(t, entry, accountId))] : [],
    recreates: true,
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
  if (!record) return planMovementRecreate(entryId, accountId);
  return {
    prepare: (entry) => [record.prepareUpdate((t) => assign(t, entry, accountId))],
    recreates: false,
  };
}

export async function planMovementRestore(
  entryId: string,
  remembered: { accountId?: string } | undefined,
): Promise<MovementPlan> {
  const record = await findMovement(entryId);
  if (record) return { prepare: (entry) => prepareMatch(record, entry), recreates: false };
  const deleted = await findDeletedRecord<Transfer>('transfers', entryId);
  const accountId = remembered ? remembered.accountId : movementAccountId(deleted);
  return accountId ? planMovementRecreate(entryId, accountId) : NO_MOVEMENT;
}

function prepareCleared(record: Transfer, entry: MovementEntry, accountId: string): Model[] {
  const isMovement = movementFromTransfer(record) !== undefined;
  if (record.deletedAt !== undefined && isMovement) return [];
  return [
    record.prepareUpdate((t) => {
      if (!isMovement) Object.assign(t, movementSides(entry.direction, accountId, entry.personId));
      t.deletedAt ??= Date.now();
    }),
  ];
}

function prepareMatch(record: Transfer, entry: MovementEntry): Model[] {
  const accountId = recordedAccountId(record, entry.direction);
  if (!accountId) return [record.prepareMarkAsDeleted()];
  if (record.deletedAt !== undefined || entry.amount <= 0)
    return prepareCleared(record, entry, accountId);
  return matches(record, entry, accountId)
    ? []
    : [record.prepareUpdate((t) => assign(t, entry, accountId))];
}

export async function prepareMovementsOfEntries(
  entries: readonly MovementEntry[],
): Promise<Model[]> {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const movements = (await transfers().query().fetch()).filter((t) => movementFromTransfer(t));
  const keptIds = movements.map((t) => t.id).filter((id) => byId.has(id));
  await markRevived(database, 'transfers', keptIds);
  return movements.flatMap((record) => {
    const entry = byId.get(record.id);
    if (!entry) return [record.prepareDestroyPermanently()];
    const ops = prepareMatch(record, entry);
    if (ops.length) claimAllColumns(record);
    return ops;
  });
}

async function planReturnedMovements(
  { returnedEntryIds, pulledMovements }: MovementCandidates,
  entries: ReadonlyMap<string, Transaction>,
  expenses: ReadonlyMap<string, Model>,
): Promise<{ id: string; prepare: () => Model[] }[]> {
  if (returnedEntryIds.length === 0) return [];
  const pulled = new Map(pulledMovements.map((m) => [m.id, m]));
  const plans = [];
  for (const record of await findDeletedRecords<Transfer>('transfers', returnedEntryIds)) {
    const { id } = record;
    const entry = entries.get(id);
    const accountId = movementAccountId(pulled.get(id) ?? record);
    if (!entry || !accountId || expenses.has(id)) continue;
    const plan = await planMovementRecreate(id, accountId);
    plans.push({ id, prepare: () => plan.prepare(entry) });
  }
  return plans;
}

export async function reconcileEntryMovements(candidates: MovementCandidates): Promise<void> {
  const { entryIds, deletedEntryIds } = candidates;
  const ids = Array.from(new Set([...entryIds, ...deletedEntryIds]));
  if (ids.length === 0) return;
  const returned: string[] = [];
  await database.write(async () => {
    const records = await findAllPresent<Transfer>('transfers', ids);
    const entries = await findAllPresent<Transaction>('transactions', ids);
    const expenses = await findAllPresent('expenses', ids);
    const people = await findAllPresent(
      'people',
      [...records.values()].flatMap((r) => movementFromTransfer(r)?.personId ?? []),
    );
    const returning = await planReturnedMovements(candidates, entries, expenses);
    const removed = new Set(deletedEntryIds);

    const ops = [...records.values()].flatMap((record): Model[] => {
      const entry = entries.get(record.id);
      if (!entry) {
        const personId = movementFromTransfer(record)?.personId;
        const personGone = personId !== undefined && !people.has(personId);
        return removed.has(record.id) && !personGone ? [record.prepareMarkAsDeleted()] : [];
      }
      if (expenses.has(record.id)) return [record.prepareMarkAsDeleted()];
      return prepareMatch(record, entry);
    });
    ops.push(...returning.flatMap((plan) => plan.prepare()));
    if (ops.length) await database.batch(ops);
    returned.push(...returning.map((plan) => plan.id));
  });
  for (const id of returned) await forgetTombstone(database, 'transfers', id);
}
