import type { Database } from '@nozbe/watermelondb';

export const CORE_TABLES = ['expenses', 'people', 'transactions'] as const;
export const FINANCE_TABLES = [
  'accounts',
  'incomes',
  'goals',
  'goal_entries',
  'transfers',
  'expense_accounts',
] as const;
export const SYNCED_TABLES = [...CORE_TABLES, ...FINANCE_TABLES] as const;
export type CoreTable = (typeof CORE_TABLES)[number];
export type FinanceTable = (typeof FINANCE_TABLES)[number];
export type SyncedTable = (typeof SYNCED_TABLES)[number];
export type Tombstones = Record<SyncedTable, string[]>;
export type RevivedIds = Record<SyncedTable, string[]>;

const KEY = 'tabkeep_sync_tombstones';
const REVIVED_KEY = 'tabkeep_sync_revived';

export const emptyTombstones = (): Tombstones =>
  Object.fromEntries(SYNCED_TABLES.map((t) => [t, [] as string[]])) as unknown as Tombstones;
const empty = emptyTombstones;

async function loadIds(database: Database, key: string): Promise<Record<SyncedTable, string[]>> {
  try {
    const raw = await database.localStorage.get<Record<SyncedTable, string[]>>(key);
    const out = empty();
    for (const t of SYNCED_TABLES)
      if (Array.isArray(raw?.[t])) out[t] = raw[t].filter((id) => typeof id === 'string');
    return out;
  } catch {
    return empty();
  }
}

export function loadTombstones(database: Database): Promise<Tombstones> {
  return loadIds(database, KEY);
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

export function markRevived(
  database: Database,
  table: SyncedTable,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return Promise.resolve();
  const run = chain.then(async () => {
    const stored = await loadIds(database, REVIVED_KEY);
    stored[table] = Array.from(new Set([...stored[table], ...ids]));
    await database.localStorage.set(REVIVED_KEY, stored);
  });
  chain = run.catch(() => {});
  return run;
}

export async function loadRevived(database: Database): Promise<RevivedIds> {
  await chain;
  return loadIds(database, REVIVED_KEY);
}

export function forgetRevived(
  database: Database,
  pushed: Partial<Record<string, readonly string[]>>,
): Promise<void> {
  chain = chain
    .then(async () => {
      const stored = await loadIds(database, REVIVED_KEY);
      let changed = false;
      for (const table of SYNCED_TABLES) {
        const done = new Set(pushed[table]);
        const remaining = stored[table].filter((id) => !done.has(id));
        changed = changed || remaining.length < stored[table].length;
        stored[table] = remaining;
      }
      if (changed) await database.localStorage.set(REVIVED_KEY, stored);
    })
    .catch(() => {});
  return chain;
}

export function flushTombstones(): Promise<void> {
  return chain;
}
