import { AppState, AppStateStatus } from 'react-native';
import type { Subscription } from 'rxjs';

import { database } from '../../db';
import { useSyncStore } from '../../store/useSyncStore';
import { isLocalAuth, supabase } from '../supabase';
import { isOnline } from './connectivity';
import { countPendingChanges, runSync, SyncClient, SyncError, toSyncError } from './syncRunner';
import { recordTombstone, SYNCED_TABLES, SyncedTable } from './tombstones';

const POLL_MS = 60_000;
const DEBOUNCE_MS = 2_000;
const BACKOFF_BASE_MS = 2_000;
const BACKOFF_MAX_MS = 60_000;
const MAX_AUTH_FAILURES = 2;

let active = false;
let generation = 0;
let current: Promise<void> | null = null;
let queued = false;
let failures = 0;
let authFailures = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let appStateSub: { remove: () => void } | null = null;
let changesSub: Subscription | null = null;
let appActive = true;

let clientOverride: SyncClient | null = null;
export function __setSyncClientForTests(client: SyncClient | null) {
  clientOverride = client;
}

function getClient(): SyncClient | null {
  if (clientOverride) return clientOverride;
  return isLocalAuth ? null : supabase;
}

function clearTimers() {
  if (retryTimer) clearTimeout(retryTimer);
  if (debounceTimer) clearTimeout(debounceTimer);
  if (pollTimer) clearInterval(pollTimer);
  retryTimer = debounceTimer = pollTimer = null;
}

function scheduleDebounced() {
  if (!active) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncNow();
  }, DEBOUNCE_MS);
}

function scheduleRetry() {
  if (!active || retryTimer) return;
  const delay = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void syncNow();
  }, delay);
}

function haltQuietly() {
  active = false;
  generation++;
  clearTimers();
  changesSub?.unsubscribe();
  changesSub = null;
  appStateSub?.remove();
  appStateSub = null;
  useSyncStore.getState().reset();
}

async function runOnce(): Promise<boolean> {
  const client = getClient();
  if (!active || !client) return false;
  const gen = generation;
  const store = useSyncStore.getState();
  store.setStatus('syncing');

  try {
    if (!(await isOnline())) {
      if (gen !== generation) return false;
      throw new SyncError('offline', 'Offline');
    }
    await runSync(database, client);
    if (gen !== generation) return false;
    failures = 0;
    authFailures = 0;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    const pending = (await countPendingChanges(database).catch(() => 0)) > 0;
    if (gen !== generation) return false;
    const s = useSyncStore.getState();
    s.markSynced(Date.now());
    s.setPending(pending);
    if (pending) scheduleDebounced();
    return true;
  } catch (raw) {
    if (gen !== generation) return false;
    const error = toSyncError(raw);
    const s = useSyncStore.getState();
    if (error.kind === 'auth') {
      authFailures++;
      if (authFailures >= MAX_AUTH_FAILURES) {
        haltQuietly();
        return false;
      }
      failures++;
      s.setStatus('error', error.message);
      scheduleRetry();
      return false;
    }
    failures++;
    s.setPending(true);
    if (error.kind === 'offline') s.setStatus('offline');
    else s.setStatus('error', error.message);
    scheduleRetry();
    return false;
  }
}

async function loop(): Promise<void> {
  let ok = true;
  do {
    queued = false;
    ok = await runOnce();
  } while (queued && ok && active);
}

export function syncNow(): Promise<void> {
  if (!active || !getClient()) return Promise.resolve();
  if (current) {
    queued = true;
    return current;
  }
  const run = loop()
    .catch(() => {})
    .finally(() => {
      if (current === run) current = null;
    });
  current = run;
  return run;
}

export function startSync(): void {
  if (active || !getClient()) return;
  active = true;
  generation++;
  failures = 0;
  authFailures = 0;
  appActive = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

  try {
    changesSub = database.withChangesForTables([...SYNCED_TABLES]).subscribe((changes) => {
      if (!changes) return;
      let dirty = false;
      for (const { record, type } of changes) {
        if (!SYNCED_TABLES.includes(record.table as SyncedTable)) continue;
        if (type === 'destroyed') recordTombstone(database, record.table as SyncedTable, record.id);
        dirty = true;
      }
      if (!dirty || current) return;
      useSyncStore.getState().setPending(true);
      scheduleDebounced();
    });
  } catch {
    changesSub = null;
  }

  appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
    appActive = state === 'active';
    if (appActive) void syncNow();
  });
  pollTimer = setInterval(() => {
    if (appActive) void syncNow();
  }, POLL_MS);

  void syncNow();
}

export function stopSync(): void {
  if (!active && !current) {
    useSyncStore.getState().reset();
    return;
  }
  haltQuietly();
  queued = false;
  current = null;
}

export function isSyncActive(): boolean {
  return active;
}
