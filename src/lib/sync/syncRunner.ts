import { Database, Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { DirtyRaw } from '@nozbe/watermelondb/RawRecord';

import { MovementCandidates, reconcileEntryMovements } from '../../db/repositories/entryMovements';
import { LedgerCandidates, reconcileAffectedLedgers } from '../../db/repositories/expenseLedger';
import { findAllPresent } from '../../db/repositories/findPresent';
import { ledgerCandidates } from './ledgerCandidates';
import { hasRows, mapLocalToServer, mapServerToLocal, ServerChanges } from './mapping';
import { movementCandidates } from './movementCandidates';
import { noteSentDeletions, trackSyncRun } from './sentDeletions';
import {
  CORE_TABLES,
  countTombstones,
  emptyTombstones,
  FINANCE_TABLES,
  flushTombstones,
  loadTombstones,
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

async function dropLocallyDeleted(database: Database, changes: LocalChanges) {
  await flushTombstones();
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

async function recreatedIds(database: Database, table: SyncedTable, ids: string[]) {
  if (ids.length === 0) return [];
  const recreated = await database
    .get(table)
    .query(Q.where('id', Q.oneOf(ids)), Q.where('_status', 'created'))
    .fetch();
  return recreated.map((r) => r.id);
}

async function liveEntryIds(database: Database, changes: LocalChanges, ids: string[]) {
  const gone = new Set(changes.transactions?.deleted ?? []);
  const entries = await findAllPresent('transactions', ids);
  return ids.filter((id) => entries.has(id) && !gone.has(id));
}

async function keepRecreatedLinks(database: Database, changes: LocalChanges) {
  const { expense_accounts: links, transfers } = changes;
  const movementIds = await liveEntryIds(database, changes, transfers?.deleted ?? []);
  const keepLinks = new Set(await recreatedIds(database, 'expense_accounts', links?.deleted ?? []));
  const keepMovements = new Set(await recreatedIds(database, 'transfers', movementIds));
  if (links) links.deleted = (links.deleted ?? []).filter((id) => !keepLinks.has(id));
  if (transfers)
    transfers.deleted = (transfers.deleted ?? []).filter((id) => !keepMovements.has(id));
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

export function runSync(database: Database, client: SyncClient): Promise<void> {
  return trackSyncRun(() => syncOnce(database, client));
}

async function syncOnce(database: Database, client: SyncClient): Promise<void> {
  financeAvailable = true;
  let financeTimestamp: number | null = null;
  let pulled: LedgerCandidates = { expenseIds: [], entryIds: [] };
  let pushedDeletions: string[] = [];
  let moved: MovementCandidates = { entryIds: [], deletedEntryIds: [] };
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
        const mapped = await reclassifyExisting(database, merged);
        pulled = await ledgerCandidates(database, mapped);
        moved = movementCandidates(mapped);
        const kept = await keepRecreatedLinks(database, mapped);
        return { changes: await dropLocallyDeleted(database, kept), timestamp: data.timestamp };
      },
      onDidPullChanges: async () => {
        pulledLedgers = Promise.all([
          reconcileAffectedLedgers(pulled, { linksSynced: financeAvailable }),
          reconcileEntryMovements(moved),
        ]);
        pulledLedgers.catch(() => {});
      },
      pushChanges: async ({ changes }) => {
        pushedDeletions = (changes as LocalChanges).transactions?.deleted ?? [];
        noteSentDeletions(pushedDeletions);
        const core = mapLocalToServer(changes, {}, CORE_TABLES);
        if (hasRows(core)) {
          const { error } = await client.rpc('push_changes', { changes: core });
          if (error) throw toSyncError(error);
        }
        const finance = mapLocalToServer(changes, {}, FINANCE_TABLES);
        if (!hasRows(finance) || (await pushFinance(client, finance))) return {};
        return { experimentalRejectedIds: idsOf(finance) };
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
