import type { Database } from '@nozbe/watermelondb';

export const SYNCED_TABLES = ['expenses', 'people', 'transactions'] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];
export type Tombstones = Record<SyncedTable, string[]>;

const KEY = 'tabkeep_sync_tombstones';

const empty = (): Tombstones => ({ expenses: [], people: [], transactions: [] });

export async function loadTombstones(database: Database): Promise<Tombstones> {
  try {
    const raw = await database.localStorage.get<Tombstones>(KEY);
    const out = empty();
    for (const t of SYNCED_TABLES) if (Array.isArray(raw?.[t])) out[t] = raw[t].filter((id) => typeof id === 'string');
    return out;
  } catch {
    return empty();
  }
}

export async function saveTombstones(database: Database, tombstones: Tombstones): Promise<void> {
  try {
    await database.localStorage.set(KEY, tombstones);
  } catch {}
}

export function countTombstones(t: Tombstones): number {
  return SYNCED_TABLES.reduce((n, table) => n + t[table].length, 0);
}

let chain: Promise<void> = Promise.resolve();

export function recordTombstone(database: Database, table: SyncedTable, id: string): void {
  chain = chain
    .then(async () => {
      const stored = await loadTombstones(database);
      if (stored[table].includes(id)) return;
      stored[table].push(id);
      await saveTombstones(database, stored);
    })
    .catch(() => {});
}

export function forgetTombstone(database: Database, table: SyncedTable, id: string): Promise<void> {
  chain = chain
    .then(async () => {
      const stored = await loadTombstones(database);
      if (!stored[table].includes(id)) return;
      stored[table] = stored[table].filter((x) => x !== id);
      await saveTombstones(database, stored);
    })
    .catch(() => {});
  return chain;
}

export function flushTombstones(): Promise<void> {
  return chain;
}
