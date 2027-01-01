import type { Model } from '@nozbe/watermelondb';
import { markRevived, SYNCED_TABLES, SyncedTable } from '../../lib/sync/tombstones';
import { database } from '../index';

function asCreated<M extends Model>(record: M): M {
  record._raw._status = 'created';
  return record;
}

export function prepareRevive<M extends Model>(record: M, change: (record: M) => void): M {
  return asCreated(record).prepareUpdate((r) => change(r as M)) as M;
}

export async function findDeletedRecords<M extends Model>(
  table: SyncedTable,
  ids?: readonly string[],
): Promise<M[]> {
  const wanted = ids && new Set(ids);
  const deletedIds = await database.adapter.getDeletedRecords(table);
  const found = wanted ? deletedIds.filter((id) => wanted.has(id)) : deletedIds;
  return Promise.all(found.map((id) => database.get<M>(table).find(id)));
}

export async function findDeletedRecord<M extends Model>(
  table: SyncedTable,
  id: string,
): Promise<M | undefined> {
  return (await findDeletedRecords<M>(table, [id]))[0];
}

export async function reviveForReplace<M extends Model>(
  table: SyncedTable,
  reusedIds: readonly string[],
): Promise<M[]> {
  await markRevived(database, table, reusedIds);
  return (await findDeletedRecords<M>(table, reusedIds)).map(asCreated);
}

export function claimAllColumns(record: Model): void {
  record._raw._changed = record.collection.schema.columnArray.map((c) => c.name).join(',');
}

export async function planReuseId<M extends Model>(
  table: SyncedTable,
  id: string,
): Promise<(write: (record: M) => void) => M> {
  await markRevived(database, table, [id]);
  const deleted = await findDeletedRecord<M>(table, id);
  return (write) =>
    deleted
      ? prepareRevive(deleted, write)
      : database.get<M>(table).prepareCreate((record) => {
          record._raw.id = id;
          write(record);
          claimAllColumns(record);
        });
}

export async function snapshotSyncedRecords(): Promise<() => void> {
  const groups = await Promise.all(
    SYNCED_TABLES.map(async (table) => [
      ...(await database.get(table).query().fetch()),
      ...(await findDeletedRecords(table)),
    ]),
  );
  const saved = groups.flat().map((record) => ({ record, raw: { ...record._raw } }));
  return () =>
    saved.forEach(({ record, raw }) => {
      Object.assign(record._raw, raw);
      record._preparedState = null;
    });
}
