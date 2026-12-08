import { Database, Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import type { SupabaseClient } from '@supabase/supabase-js';

import { mapLocalToServer, mapServerToLocal } from './mapping';
import { countTombstones, flushTombstones, loadTombstones, saveTombstones, SYNCED_TABLES, Tombstones } from './tombstones';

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
  if (e.status === 401 || e.code === 'PGRST301' || e.code === 'PGRST303' || /not authenticated|jwt/i.test(message)) {
    return new SyncError('auth', message);
  }
  const hasServerCode = !!e.code || (typeof e.status === 'number' && e.status > 0);
  if (!hasServerCode && /network|fetch|abort|time(d)? ?out|failed to|offline/i.test(message)) {
    return new SyncError('offline', message);
  }
  return new SyncError('server', message);
}

export type SyncClient = Pick<SupabaseClient, 'rpc'>;

async function reclassifyExisting(database: Database, changes: ReturnType<typeof mapServerToLocal>) {
  for (const table of SYNCED_TABLES) {
    const created = changes[table].created ?? [];
    if (created.length === 0) continue;
    const ids = created.map((r) => r.id as string);
    const existing = new Set((await database.get(table).query(Q.where('id', Q.oneOf(ids))).fetch()).map((r) => r.id));
    if (existing.size === 0) continue;
    changes[table].created = created.filter((r) => !existing.has(r.id as string));
    changes[table].updated = [...(changes[table].updated ?? []), ...created.filter((r) => existing.has(r.id as string))];
  }
  return changes;
}

async function dropLocallyDeleted(database: Database, changes: ReturnType<typeof mapServerToLocal>) {
  await flushTombstones();
  const stored = await loadTombstones(database);
  for (const table of SYNCED_TABLES) {
    if (stored[table].length === 0) continue;
    const dead = new Set(stored[table]);
    changes[table].created = (changes[table].created ?? []).filter((r) => !dead.has(r.id as string));
    changes[table].updated = (changes[table].updated ?? []).filter((r) => !dead.has(r.id as string));
  }
  return changes;
}

async function pushTombstones(database: Database, client: SyncClient): Promise<void> {
  await flushTombstones();
  const stored = await loadTombstones(database);
  if (countTombstones(stored) === 0) return;

  const deleted: Tombstones = { expenses: [], people: [], transactions: [] };
  for (const table of SYNCED_TABLES) {
    const ids = stored[table];
    if (ids.length === 0) continue;
    const alive = await database.get(table).query(Q.where('id', Q.oneOf(ids))).fetch();
    const aliveIds = new Set(alive.map((r) => r.id));
    deleted[table] = ids.filter((id) => !aliveIds.has(id));
  }

  if (countTombstones(deleted) > 0) {
    const payload = mapLocalToServer({}, deleted);
    const { error } = await client.rpc('push_changes', { changes: payload });
    if (error) throw toSyncError(error);
  }

  const current = await loadTombstones(database);
  const sent = new Set<string>(SYNCED_TABLES.flatMap((t) => stored[t].map((id) => `${t}:${id}`)));
  const remaining: Tombstones = { expenses: [], people: [], transactions: [] };
  for (const table of SYNCED_TABLES) remaining[table] = current[table].filter((id) => !sent.has(`${table}:${id}`));
  await saveTombstones(database, remaining);
}

export async function runSync(database: Database, client: SyncClient): Promise<void> {
  try {
    await synchronize({
      database,
      pullChanges: async ({ lastPulledAt }) => {
        const { data, error } = await client.rpc('pull_changes', { last_pulled_at: lastPulledAt ?? null });
        if (error) throw toSyncError(error);
        if (!data || typeof data.timestamp !== 'number') throw new SyncError('server', 'Invalid pull response');
        const mapped = await reclassifyExisting(database, mapServerToLocal(data.changes));
        return { changes: await dropLocallyDeleted(database, mapped), timestamp: data.timestamp };
      },
      pushChanges: async ({ changes }) => {
        const payload = mapLocalToServer(changes, { expenses: [], people: [], transactions: [] });
        const { error } = await client.rpc('push_changes', { changes: payload });
        if (error) throw toSyncError(error);
      },
    });
    await pushTombstones(database, client);
  } catch (error) {
    throw toSyncError(error);
  }
}

export async function countPendingChanges(database: Database): Promise<number> {
  await flushTombstones();
  let total = countTombstones(await loadTombstones(database));
  for (const table of SYNCED_TABLES) {
    total += await database.get(table).query(Q.where('_status', Q.notEq('synced'))).fetchCount();
  }
  return total;
}
