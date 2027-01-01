import { Database, Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { DirtyRaw } from '@nozbe/watermelondb/RawRecord';

import { reconcileEntryMovements } from '../../db/repositories/entryMovements';
import { LedgerCandidates, reconcileAffectedLedgers } from '../../db/repositories/expenseLedger';
import { ledgerCandidates } from './ledgerCandidates';
import { hasRows, mapLocalToServer, mapServerToLocal, ServerChanges } from './mapping';
import { movementCandidates, NO_MOVEMENT_CANDIDATES } from './movementCandidates';
import {
  beginPulledDeletions,
  CORE_TABLES,
  countTombstones,
  emptyTombstones,
  endPulledDeletions,
  FINANCE_TABLES,
  flushTombstones,
  forgetRevived,
  forgetTombstones,
  loadRevived,
  loadTombstones,
  revivalCount,
  saveTombstones,
  SYNCED_TABLES,
  SyncedTable,
  Tombstones,
} from './tombstones';

export type SyncErrorKind = 'offline' | 'auth' | 'server';

export class SyncError extends Error {
  kind: SyncErrorKind;
  constructor(kind: SyncErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

interface RpcErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

export function toSyncError(error: unknown): SyncError {
  if (error instanceof SyncError) return error;
  const e = (error ?? {}) as RpcErrorLike;
  const message = typeof e.message === 'string' && e.message ? e.message : 'Sync failed';
  if (
    e.status === 401 ||
    e.code === 'PGRST301' ||
    e.code === 'PGRST303' ||
    /not authenticated|jwt/i.test(message)
  ) {
    return new SyncError('auth', message);
  }
  const hasServerCode = !!e.code || (typeof e.status === 'number' && e.status > 0);
  if (!hasServerCode && /network|fetch|abort|time(d)? ?out|failed to|offline/i.test(message)) {
    return new SyncError('offline', message);
  }
  return new SyncError('server', message);
}

export type SyncClient = Pick<SupabaseClient, 'rpc'>;

type LocalChanges = ReturnType<typeof mapServerToLocal>;

const FINANCE_CURSOR_KEY = 'tabkeep_sync_finance_pulled_at';
const MISSING_CODES = new Set(['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42883', '42703']);

let financeAvailable = true;

export function isFinanceSyncAvailable(): boolean {
  return financeAvailable;
}

export function isMissingServerObject(error: unknown): boolean {
  const e = (error ?? {}) as RpcErrorLike;
  if (typeof e.code === 'string' && MISSING_CODES.has(e.code)) return true;
  if (e.status === 404) return true;
  const message = typeof e.message === 'string' ? e.message : '';
  return /does not exist|could not find the (function|table)|schema cache/i.test(message);
}

async function loadFinanceCursor(database: Database): Promise<number | null> {
  try {
    const value = await database.localStorage.get<number>(FINANCE_CURSOR_KEY);
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

async function saveFinanceCursor(database: Database, value: number): Promise<void> {
  try {
    await database.localStorage.set(FINANCE_CURSOR_KEY, value);
  } catch {}
}

const activeTables = (): readonly SyncedTable[] => (financeAvailable ? SYNCED_TABLES : CORE_TABLES);

async function reclassifyExisting(database: Database, changes: LocalChanges) {
  for (const table of Object.keys(changes) as SyncedTable[]) {
    const created = changes[table].created ?? [];
    if (created.length === 0) continue;
    const ids = created.map((r) => r.id as string);
    const existing = new Set(
      (
        await database
          .get(table)
          .query(Q.where('id', Q.oneOf(ids)))
          .fetch()
      ).map((r) => r.id),
    );
    for (const id of await database.adapter.getDeletedRecords(table)) existing.add(id);
    if (existing.size === 0) continue;
    changes[table].created = created.filter((r) => !existing.has(r.id as string));
    changes[table].updated = [
      ...(changes[table].updated ?? []),
      ...created.filter((r) => existing.has(r.id as string)),
    ];
  }
  return changes;
}

async function forgetLiveTombstones(database: Database): Promise<void> {
  await flushTombstones();
  const stored = await loadTombstones(database);
  const live: Record<string, string[]> = {};
  for (const table of SYNCED_TABLES) {
    if (stored[table].length === 0) continue;
    const present = await database
      .get(table)
      .query(Q.where('id', Q.oneOf(stored[table])))
      .fetch();
    live[table] = present.map((r) => r.id);
  }
  await forgetTombstones(database, live);
}

async function dropLocallyDeleted(database: Database, changes: LocalChanges) {
  await forgetLiveTombstones(database);
  const stored = await loadTombstones(database);
  for (const table of Object.keys(changes) as SyncedTable[]) {
    if (stored[table].length === 0) continue;
    const dead = new Set(stored[table]);
    changes[table].created = (changes[table].created ?? []).filter(
      (r) => !dead.has(r.id as string),
    );
    changes[table].updated = (changes[table].updated ?? []).filter(
      (r) => !dead.has(r.id as string),
    );
  }
  return changes;
}

const liveIds = (database: Database, table: string, ids: readonly string[]) =>
  ids.filter((id) => {
    const record = database.get(table)._cache.get(id);
    return !!record && record._raw._status !== 'deleted';
  });

const defineLive = (target: object, key: string, read: () => string[]) =>
  Object.defineProperty(target, key, { enumerable: true, configurable: true, get: read });

async function dropRevived(database: Database, changes: LocalChanges) {
  for (const table of Object.keys(changes) as SyncedTable[]) {
    const deleted = changes[table].deleted ?? [];
    if (deleted.length === 0) continue;
    const present = await database
      .get(table)
      .query(Q.where('id', Q.oneOf(deleted)))
      .fetch();
    const markedIds = new Set((await loadRevived(database))[table]);
    const keep = new Set(
      present.filter((r) => markedIds.has(r.id) && r._raw._status !== 'synced').map((r) => r.id),
    );
    const presentIds = new Set(present.map((r) => r.id));
    const absent = deleted.filter((id) => !presentIds.has(id));
    defineLive(changes[table], 'deleted', () => {
      const revivedSince = new Set(liveIds(database, table, absent));
      return deleted.filter((id) => !keep.has(id) && !revivedSince.has(id));
    });
  }
  return changes;
}

function rejectedIds(
  database: Database,
  changes: LocalChanges,
  unsent: Record<string, string[]>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const table of Object.keys(changes)) {
    const deleted = changes[table].deleted ?? [];
    defineLive(out, table, () => [
      ...liveIds(database, table, deleted),
      ...(unsent[table] ?? []),
    ]);
  }
  return out;
}

async function keepRecreatedLinks(database: Database, changes: LocalChanges) {
  const links = changes.expense_accounts;
  const ids = links?.deleted ?? [];
  if (ids.length === 0) return changes;
  const recreated = await database
    .get('expense_accounts')
    .query(Q.where('id', Q.oneOf(ids)), Q.where('_status', 'created'))
    .fetch();
  const keep = new Set(recreated.map((r) => r.id));
  links.deleted = ids.filter((id) => !keep.has(id));
  return changes;
}

function emptyChanges(tables: readonly SyncedTable[]): LocalChanges {
  const out: LocalChanges = {};
  for (const t of tables) out[t] = { created: [], updated: [], deleted: [] };
  return out;
}

function idsOf(changes: ServerChanges): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [table, c] of Object.entries(changes)) {
    const ids = [...c.created, ...c.updated].map((r: DirtyRaw) => r.id as string).concat(c.deleted);
    if (ids.length) out[table] = ids;
  }
  return out;
}

function savedIdsOf(changes: ServerChanges): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(changes).map(([table, c]) => [
      table,
      [...c.created, ...c.updated].map((r: DirtyRaw) => r.id as string),
    ]),
  );
}

function deletedIdsOf(
  changes: Record<string, { deleted?: string[] }>,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(changes).map(([table, c]) => [table, [...(c.deleted ?? [])]]),
  );
}

async function pushFinance(client: SyncClient, payload: ServerChanges): Promise<boolean> {
  if (!financeAvailable) return false;
  const { error } = await client.rpc('push_finance_changes', { changes: payload });
  if (!error) return true;
  if (isMissingServerObject(error)) {
    financeAvailable = false;
    return false;
  }
  throw toSyncError(error);
}

async function pushTombstones(database: Database, client: SyncClient): Promise<void> {
  await flushTombstones();
  const stored = await loadTombstones(database);
  if (countTombstones(stored) === 0) return;
  const deleted = emptyTombstones();
  for (const table of SYNCED_TABLES) {
    const ids = stored[table];
    if (ids.length === 0) continue;
    const alive = await database
      .get(table)
      .query(Q.where('id', Q.oneOf(ids)))
      .fetch();
    const aliveIds = new Set(alive.map((r) => r.id));
    deleted[table] = ids.filter((id) => !aliveIds.has(id));
  }

  const sentTables = new Set<SyncedTable>();
  const core = mapLocalToServer({}, deleted, CORE_TABLES);
  if (hasRows(core)) {
    const { error } = await client.rpc('push_changes', { changes: core });
    if (error) throw toSyncError(error);
  }
  CORE_TABLES.forEach((t) => sentTables.add(t));
  const finance = mapLocalToServer({}, deleted, FINANCE_TABLES);
  if (!hasRows(finance) || (await pushFinance(client, finance)))
    FINANCE_TABLES.forEach((t) => sentTables.add(t));

  const current = await loadTombstones(database);
  const sent = new Set<string>(
    SYNCED_TABLES.filter((t) => sentTables.has(t)).flatMap((t) =>
      stored[t].map((id) => `${t}:${id}`),
    ),
  );
  const remaining: Tombstones = emptyTombstones();
  for (const table of SYNCED_TABLES)
    remaining[table] = current[table].filter((id) => !sent.has(`${table}:${id}`));
  await saveTombstones(database, remaining);
}

async function pullFinance(
  database: Database,
  client: SyncClient,
): Promise<{ changes: LocalChanges; timestamp: number | null }> {
  const { data, error } = await client.rpc('pull_finance_changes', {
    last_pulled_at: await loadFinanceCursor(database),
  });
  if (error) {
    if (!isMissingServerObject(error)) throw toSyncError(error);
    financeAvailable = false;
    return { changes: emptyChanges(FINANCE_TABLES), timestamp: null };
  }
  if (!data || typeof data.timestamp !== 'number')
    throw new SyncError('server', 'Invalid pull response');
  return { changes: mapServerToLocal(data.changes, FINANCE_TABLES), timestamp: data.timestamp };
}

export async function runSync(database: Database, client: SyncClient): Promise<void> {
  financeAvailable = true;
  let financeTimestamp: number | null = null;
  let pulled: LedgerCandidates = { expenseIds: [], entryIds: [] };
  let pushedDeletions: string[] = [];
  let moved = NO_MOVEMENT_CANDIDATES;
  let pulledLedgers: Promise<unknown> = Promise.resolve();
  try {
    await synchronize({
      database,
      pullChanges: async ({ lastPulledAt }) => {
        const { data, error } = await client.rpc('pull_changes', {
          last_pulled_at: lastPulledAt ?? null,
        });
        if (error) throw toSyncError(error);
        if (!data || typeof data.timestamp !== 'number')
          throw new SyncError('server', 'Invalid pull response');
        const finance = await pullFinance(database, client);
        financeTimestamp = finance.timestamp;
        const merged = { ...mapServerToLocal(data.changes, CORE_TABLES), ...finance.changes };
        await beginPulledDeletions(database, deletedIdsOf(merged));
        const mapped = await reclassifyExisting(database, merged);
        pulled = await ledgerCandidates(database, mapped);
        moved = await movementCandidates(database, mapped);
        const kept = await keepRecreatedLinks(database, mapped);
        const live = await dropRevived(database, await dropLocallyDeleted(database, kept));
        return { changes: live, timestamp: data.timestamp };
      },
      onDidPullChanges: async () => {
        endPulledDeletions();
        pulledLedgers = Promise.all([
          reconcileAffectedLedgers(pulled, { linksSynced: financeAvailable }),
          reconcileEntryMovements(moved),
        ]);
        pulledLedgers.catch(() => {});
      },
      pushChanges: async ({ changes }) => {
        const revivalsAtPush = revivalCount();
        pushedDeletions = (changes as LocalChanges).transactions?.deleted ?? [];
        const core = mapLocalToServer(changes, {}, CORE_TABLES);
        if (hasRows(core)) {
          const { error } = await client.rpc('push_changes', { changes: core });
          if (error) throw toSyncError(error);
        }
        const finance = mapLocalToServer(changes, {}, FINANCE_TABLES);
        const financePushed = !hasRows(finance) || (await pushFinance(client, finance));
        const sent = financePushed ? { ...core, ...finance } : core;
        await forgetTombstones(database, deletedIdsOf(sent));
        await forgetRevived(database, savedIdsOf(sent), revivalsAtPush);
        return {
          experimentalRejectedIds: rejectedIds(database, changes, financePushed ? {} : idsOf(finance)),
        };
      },
    });
    await pulledLedgers;
    await reconcileAffectedLedgers(
      { expenseIds: [], entryIds: pushedDeletions },
      { linksSynced: financeAvailable },
    );
    if (financeAvailable && financeTimestamp !== null)
      await saveFinanceCursor(database, financeTimestamp);
    await pushTombstones(database, client);
  } catch (error) {
    throw toSyncError(error);
  } finally {
    endPulledDeletions();
  }
}

export async function countPendingChanges(database: Database): Promise<number> {
  await flushTombstones();
  const tables = activeTables();
  const stored = await loadTombstones(database);
  let total = tables.reduce((n, t) => n + stored[t].length, 0);
  for (const table of tables) {
    total += await database
      .get(table)
      .query(Q.where('_status', Q.notEq('synced')))
      .fetchCount();
  }
  return total;
}
