import { Database, Q } from '@nozbe/watermelondb';

import type { DirtyRaw } from '@nozbe/watermelondb/RawRecord';

import type { LedgerCandidates } from '../../db/repositories/expenseLedger';
import type { mapServerToLocal } from './mapping';
import type { SyncedTable } from './tombstones';

type LocalChanges = ReturnType<typeof mapServerToLocal>;
type TableChanges = LocalChanges[string];

const writtenIds = (changes: TableChanges | undefined): string[] =>
  [...(changes?.created ?? []), ...(changes?.updated ?? [])].map((r) => r.id as string);

async function changedIds(
  database: Database,
  table: SyncedTable,
  changes: TableChanges | undefined,
): Promise<string[]> {
  const deleted = changes?.deleted ?? [];
  const ids = writtenIds(changes);
  if (ids.length === 0) return deleted;
  const records = await database
    .get(table)
    .query(Q.where('id', Q.oneOf(ids)))
    .fetch();
  const local = new Map(records.map((r) => [r.id, r._raw as DirtyRaw]));
  const isEcho = (row: DirtyRaw) => {
    const raw = local.get(row.id as string);
    return raw?._status === 'synced' && Object.keys(row).every((c) => raw[c] === row[c]);
  };
  const written = [...(changes?.created ?? []), ...(changes?.updated ?? [])];
  return [...written.filter((row) => !isEcho(row)).map((row) => row.id as string), ...deleted];
}

async function unsyncedEntryIds(database: Database, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const records = await database
    .get('transactions')
    .query(Q.where('id', Q.oneOf(ids)), Q.where('_status', Q.notEq('synced')))
    .fetch();
  return records.map((r) => r.id);
}

export async function ledgerCandidates(
  database: Database,
  changes: LocalChanges,
): Promise<LedgerCandidates> {
  const { expenses, expense_accounts: links, transactions } = changes;
  return {
    expenseIds: [
      ...(await changedIds(database, 'expenses', expenses)),
      ...(await changedIds(database, 'expense_accounts', links)),
    ],
    entryIds: [
      ...writtenIds(transactions),
      ...(await unsyncedEntryIds(database, transactions?.deleted ?? [])),
    ],
  };
}
