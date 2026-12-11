jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: [m.Expense, m.Person, m.Transaction, m.LogSheetRecord] }) };
});

let mockLocalAuth = false;
jest.mock('../lib/supabase', () => ({
  get isLocalAuth() {
    return mockLocalAuth;
  },
  supabase: {},
  auth: {},
}));

let mockOnline = true;
jest.mock('../lib/sync/connectivity', () => ({ isOnline: jest.fn(async () => mockOnline) }));

import { database } from '../db/index';
import { createEntry, createPerson, permanentlyDeletePerson } from '../db/repositories/people';
import { moveExpenseToBin, permanentlyDeleteExpense } from '../db/repositories/expenses';
import { __setSyncClientForTests, startSync, stopSync, syncNow } from '../lib/sync/syncEngine';
import { useSyncStore } from '../store/useSyncStore';

type Row = Record<string, any> & { id: string };
const TABLES = ['expenses', 'people', 'transactions'] as const;

class FakeServer {
  rows: Record<string, Map<string, Row & { _ins: number; _upd: number; _del: number | null }>> = {
    expenses: new Map(),
    people: new Map(),
    transactions: new Map(),
  };
  clock = 1000;
  rpcCalls: string[] = [];
  pushCalls: any[] = [];
  failWith: any = null;
  inFlight = 0;
  maxInFlight = 0;
  delay = 0;

  tick() {
    return ++this.clock;
  }

  put(table: string, row: Row) {
    const existing = this.rows[table].get(row.id);
    const t = this.tick();
    this.rows[table].set(row.id, { ...existing, ...row, _ins: existing?._ins ?? t, _upd: t, _del: existing?._del ?? null } as any);
  }

  async rpc(name: string, args: any) {
    this.rpcCalls.push(name);
    this.inFlight++;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    try {
      if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
      if (this.failWith) return { data: null, error: this.failWith };
      if (name === 'pull_changes') {
        const cutoff = args.last_pulled_at ?? 0;
        const changes: any = {};
        for (const t of TABLES) {
          const strip = ({ _ins, _upd, _del, ...r }: any) => ({ ...r, user_id: 'u1' });
          const all = [...this.rows[t].values()];
          changes[t] = {
            created: all.filter((r) => r._ins > cutoff && r._del === null).map(strip),
            updated: all.filter((r) => r._ins <= cutoff && r._upd > cutoff && r._del === null).map(strip),
            deleted: all.filter((r) => r._del !== null && r._del > cutoff).map((r) => r.id),
          };
        }
        return { data: { changes, timestamp: this.tick() }, error: null };
      }
      this.pushCalls.push(args.changes);
      for (const t of TABLES) {
        const c = args.changes[t];
        for (const r of [...(c?.created ?? []), ...(c?.updated ?? [])]) this.put(t, r);
        for (const id of c?.deleted ?? []) {
          const row = this.rows[t].get(id);
          if (row) row._del = this.tick();
        }
      }
      return { data: null, error: null };
    } finally {
      this.inFlight--;
    }
  }

  live(table: string) {
    return [...this.rows[table].values()].filter((r) => r._del === null);
  }
}

let server: FakeServer;

async function seedLocal() {
  const person = await createPerson('Ali', '0300');
  await createEntry(person.id, { amount: 1, direction: 'gave', note: 'one paisa', occurredAt: new Date(5000) });
  await database.write(async () => {
    await database.get('expenses').create((r: any) => {
      r._setRaw('amount', 1);
      r._setRaw('category', 'food');
      r._setRaw('occurred_at', 1000);
      r._setRaw('source', 'manual');
      r._setRaw('created_at', 1000);
    });
  });
  return person;
}

async function wipeLocal() {
  await database.write(() => database.unsafeResetDatabase());
}

beforeEach(async () => {
  jest.useRealTimers();
  stopSync();
  await wipeLocal();
  mockOnline = true;
  mockLocalAuth = false;
  server = new FakeServer();
  __setSyncClientForTests(server as any);
  useSyncStore.getState().reset();
});

afterEach(() => {
  stopSync();
  __setSyncClientForTests(null);
});

const localRows = async (t: string) => (await database.get(t).query().fetch()) as any[];

describe('cloud sync', () => {
  it('first sync uploads all local rows and keeps integers', async () => {
    await seedLocal();
    startSync();
    await syncNow();
    expect(useSyncStore.getState().status).toBe('synced');
    expect(useSyncStore.getState().lastSyncedAt).not.toBeNull();
    expect(server.live('people')).toHaveLength(1);
    expect(server.live('transactions')).toHaveLength(1);
    expect(server.live('expenses')).toHaveLength(1);
    expect(server.live('transactions')[0].amount).toBe(1);
    expect(server.live('expenses')[0].amount).toBe(1);
    expect(Number.isInteger(server.live('expenses')[0].occurred_at)).toBe(true);
  });

  it('empty server never deletes or duplicates local rows, repeated syncs are stable', async () => {
    await seedLocal();
    startSync();
    await syncNow();
    await syncNow();
    await syncNow();
    expect(await localRows('people')).toHaveLength(1);
    expect(await localRows('transactions')).toHaveLength(1);
    expect(await localRows('expenses')).toHaveLength(1);
    expect(server.live('people')).toHaveLength(1);
    expect(useSyncStore.getState().pendingChanges).toBe(false);
  });

  it('pulls server-side changes', async () => {
    server.put('people', { id: 'srv1', name: 'Zed', phone: null, created_at: 5, deleted_at: null });
    server.put('expenses', { id: 'srv2', amount: 12345, category: 'food', note: null, occurred_at: 9, source: 'manual', receipt_image: null, created_at: 9, deleted_at: null });
    startSync();
    await syncNow();
    const people = await localRows('people');
    expect(people.map((p) => p.id)).toEqual(['srv1']);
    expect((await localRows('expenses'))[0].amount).toBe(12345);

    server.put('people', { id: 'srv1', name: 'Zed2', phone: null, created_at: 5, deleted_at: null });
    await syncNow();
    expect((await localRows('people'))[0].name).toBe('Zed2');
  });

  it('propagates edits, soft deletes and permanent deletes', async () => {
    const person = await seedLocal();
    startSync();
    await syncNow();

    const exp = (await localRows('expenses'))[0];
    await moveExpenseToBin(exp.id);
    await syncNow();
    expect(server.rows.expenses.get(exp.id)!.deleted_at).toBeGreaterThan(0);
    expect(server.live('expenses')).toHaveLength(1);

    await permanentlyDeleteExpense(exp.id);
    await syncNow();
    expect(server.live('expenses')).toHaveLength(0);

    await permanentlyDeletePerson(person.id);
    await syncNow();
    expect(server.live('people')).toHaveLength(0);
    expect(server.live('transactions')).toHaveLength(0);
  });

  it('pushes markAsDeleted transactions as deleted ids', async () => {
    await seedLocal();
    startSync();
    await syncNow();
    const tx = (await localRows('transactions'))[0];
    await database.write(async () => {
      await tx.markAsDeleted();
    });
    await syncNow();
    expect(server.live('transactions')).toHaveLength(0);
    expect(await localRows('transactions')).toHaveLength(0);
  });

  it('goes offline then recovers', async () => {
    await seedLocal();
    mockOnline = false;
    startSync();
    await syncNow();
    expect(useSyncStore.getState().status).toBe('offline');
    expect(useSyncStore.getState().pendingChanges).toBe(true);
    expect(server.live('people')).toHaveLength(0);

    mockOnline = true;
    await syncNow();
    expect(useSyncStore.getState().status).toBe('synced');
    expect(server.live('people')).toHaveLength(1);
  });

  it('treats network rpc errors as offline and server errors as error', async () => {
    await seedLocal();
    startSync();
    server.failWith = { message: 'TypeError: Network request failed', code: '', status: 0 };
    await syncNow();
    expect(useSyncStore.getState().status).toBe('offline');

    server.failWith = { message: 'new row violates row-level security policy', code: '42501', status: 403 };
    await syncNow();
    expect(useSyncStore.getState().status).toBe('error');
    expect(useSyncStore.getState().lastError).toMatch(/row-level/);

    server.failWith = null;
    await syncNow();
    expect(useSyncStore.getState().status).toBe('synced');
  });

  it('retries with backoff automatically after going offline', async () => {
    await seedLocal();
    jest.useFakeTimers();
    mockOnline = false;
    startSync();
    await jest.advanceTimersByTimeAsync(10);
    expect(useSyncStore.getState().status).toBe('offline');
    mockOnline = true;
    await jest.advanceTimersByTimeAsync(2100);
    expect(useSyncStore.getState().status).toBe('synced');
    expect(server.live('people')).toHaveLength(1);
  });

  it('is single-flight', async () => {
    await seedLocal();
    server.delay = 20;
    startSync();
    await Promise.all([syncNow(), syncNow(), syncNow()]);
    expect(server.maxInFlight).toBe(1);
  });

  it('debounces local writes into an upload', async () => {
    startSync();
    await syncNow();
    jest.useFakeTimers();
    await seedLocal();
    expect(useSyncStore.getState().pendingChanges).toBe(true);
    await jest.advanceTimersByTimeAsync(2500);
    jest.useRealTimers();
    await syncNow();
    expect(server.live('people')).toHaveLength(1);
  });

  it('is a no-op in local-auth mode and when signed out', async () => {
    await seedLocal();
    __setSyncClientForTests(null);
    mockLocalAuth = true;
    startSync();
    await syncNow();
    expect(server.rpcCalls).toHaveLength(0);
    expect(useSyncStore.getState().status).toBe('idle');

    mockLocalAuth = false;
    __setSyncClientForTests(server as any);
    await syncNow();
    expect(server.rpcCalls).toHaveLength(0);
  });

  it('stopSync clears state and halts further syncs', async () => {
    await seedLocal();
    startSync();
    await syncNow();
    stopSync();
    expect(useSyncStore.getState().status).toBe('idle');
    expect(useSyncStore.getState().lastSyncedAt).toBeNull();
    const calls = server.rpcCalls.length;
    await syncNow();
    expect(server.rpcCalls.length).toBe(calls);
  });

  it('auth errors stop quietly', async () => {
    await seedLocal();
    server.failWith = { message: 'JWT expired', code: 'PGRST301', status: 401 };
    startSync();
    await syncNow();
    await syncNow();
    expect(useSyncStore.getState().status).toBe('idle');
    expect(useSyncStore.getState().lastError).toBeNull();
  });
});
