import { Database, Q } from '@nozbe/watermelondb';

import type { DirtyRaw } from '@nozbe/watermelondb/RawRecord';

import type { MovementCandidates, PulledMovement } from '../../db/repositories/entryMovements';
import type { mapServerToLocal } from './mapping';

type LocalChanges = ReturnType<typeof mapServerToLocal>;

export const NO_MOVEMENT_CANDIDATES: MovementCandidates = {
  entryIds: [],
  deletedEntryIds: [],
  returnedEntryIds: [],
  pulledMovements: [],
};

const writtenRows = (changes: LocalChanges[string] | undefined): DirtyRaw[] => [
  ...(changes?.created ?? []),
  ...(changes?.updated ?? []),
];
const idOf = (row: DirtyRaw) => row.id as string;

const toPulledMovement = (row: DirtyRaw): PulledMovement => ({
  id: idOf(row),
  fromAccountId: row.from_account_id as string,
  toAccountId: row.to_account_id as string,
  deletedAt: (row.deleted_at as number | null) ?? undefined,
});

async function absentLocally(database: Database, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const live = await database
    .get('transactions')
    .query(Q.where('id', Q.oneOf(ids)))
    .fetch();
  const known = new Set([
    ...live.map((r) => r.id),
    ...(await database.adapter.getDeletedRecords('transactions')),
  ]);
  return ids.filter((id) => !known.has(id));
}

export async function movementCandidates(
  database: Database,
  { transactions, transfers }: LocalChanges,
): Promise<MovementCandidates> {
  const entryIds = writtenRows(transactions).map(idOf);
  return {
    entryIds: [...entryIds, ...writtenRows(transfers).map(idOf)],
    deletedEntryIds: [...(transactions?.deleted ?? [])],
    returnedEntryIds: await absentLocally(database, entryIds),
    pulledMovements: writtenRows(transfers).map(toPulledMovement),
  };
}
