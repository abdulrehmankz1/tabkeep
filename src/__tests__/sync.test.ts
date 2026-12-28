jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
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
import {
  createAccount,
  createTransfer,
  ensureDefaultAccount,
  moveAccountToBin,
  permanentlyDeleteAccount,
  setExpenseAccount,
} from '../db/repositories/accounts';
import { createIncome } from '../db/repositories/incomes';
import { isMissingServerObject, isFinanceSyncAvailable } from '../lib/sync/syncRunner';
import { mapLocalToServer, mapServerToLocal } from '../lib/sync/mapping';

type Row = Record<string, any> & { id: string };
const TABLES = ['expenses', 'people', 'transactions'] as const;
const FIN_TABLES = ['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'] as const;

class FakeServer {
  rows: Record<string, Map<string, Row & { _ins: number; _upd: number; _del: number | null }>> = Object.fromEntries(
    [...TABLES, ...FIN_TABLES].map((t) => [t, new Map()]),
  );
  finance = false;
  financeError: any = { code: 'PGRST202', message: 'Could not find the function public.pull_finance_changes in the schema cache' };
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
      const isFinance = name === 'pull_finance_changes' || name === 'push_finance_changes';
      if (isFinance && !this.finance) return { data: null, error: this.financeError };
      const tables: readonly string[] = isFinance ? FIN_TABLES : TABLES;
      if (name === 'pull_changes' || name === 'pull_finance_changes') {
        const cutoff = args.last_pulled_at ?? 0;
        const changes: any = {};
        for (const t of tables) {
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
      for (const t of tables) {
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

describe('finance sync (accounts, income, goals)', () => {
  async function seedFinance() {
    await ensureDefaultAccount(1000);
    const bank = await createAccount({ name: 'Bank', kind: 'bank' });
    await createIncome({ accountId: 'primary', amount: 5000, category: 'Salary', occurredAt: new Date(2000) });
    await createTransfer({ fromAccountId: 'primary', toAccountId: bank.id, amount: 100, occurredAt: new Date(3000) });
    return bank;
  }

  it('recognises missing-table and missing-function errors', () => {
    expect(isMissingServerObject({ code: 'PGRST202', message: 'x' })).toBe(true);
    expect(isMissingServerObject({ code: 'PGRST205', message: 'x' })).toBe(true);
    expect(isMissingServerObject({ code: '42P01', message: 'relation "public.accounts" does not exist' })).toBe(true);
    expect(isMissingServerObject({ status: 404, message: 'Not Found' })).toBe(true);
    expect(isMissingServerObject({ message: 'Could not find the table public.goals in the schema cache' })).toBe(true);
    expect(isMissingServerObject({ code: '22023', message: 'sync: field amount is required' })).toBe(false);
    expect(isMissingServerObject(null)).toBe(false);
  });

  it('maps booleans, integers and fallbacks for the new tables', () => {
    const out = mapLocalToServer(
      {
        accounts: {
          created: [{ id: 'a', name: '', kind: 'bank', icon: 'building', color: '#8FB3E0', opening_balance: 12.6, balance_start_at: 5, is_default: 1, archived: false, sort_order: null, created_at: 7 }],
        },
        expense_accounts: { updated: [{ id: 'e', expense_id: 'e', account_id: 'a', created_at: 3 }] },
      },
      { transfers: ['t9'] },
    );
    expect(out.accounts.created[0]).toEqual({
      id: 'a', name: 'Account', kind: 'bank', icon: 'building', color: '#8FB3E0', opening_balance: 13,
      balance_start_at: 5, is_default: true, archived: false, sort_order: 0, created_at: 7, deleted_at: null,
    });
    expect(out.expense_accounts.updated).toHaveLength(1);
    expect(out.transfers.deleted).toEqual(['t9']);
    const back = mapServerToLocal({ goals: { created: [{ id: 'g', name: 'G', icon: 'gift', color: '#fff', target_amount: '100', status: null, created_at: 1, user_id: 'u' }] } });
    expect(back.goals.created![0]).toMatchObject({ id: 'g', target_amount: 100, status: 'active', target_date: null });
    expect(back.goals.created![0]).not.toHaveProperty('user_id');
    expect(back.expenses.created).toEqual([]);
  });

  it('skips the finance tables silently while the server lacks them, without breaking expense sync', async () => {
    await seedLocal();
    await seedFinance();
    startSync();
    await syncNow();
    expect(useSyncStore.getState().status).toBe('synced');
    expect(useSyncStore.getState().pendingChanges).toBe(false);
    expect(isFinanceSyncAvailable()).toBe(false);
    expect(server.live('expenses')).toHaveLength(1);
    expect(server.live('people')).toHaveLength(1);
    expect(server.live('accounts')).toHaveLength(0);
    const pendingAccounts = await database.get('accounts').query().fetch();
    expect(pendingAccounts.every((r: any) => r._raw._status !== 'synced')).toBe(true);

    server.finance = true;
    await syncNow();
    expect(isFinanceSyncAvailable()).toBe(true);
    expect(server.live('accounts').map((r) => r.id).sort()).toContain('primary');
    expect(server.live('accounts')).toHaveLength(2);
    expect(server.live('incomes')).toHaveLength(1);
    expect(server.live('transfers')).toHaveLength(1);
    expect(server.live('accounts').find((r) => r.id === 'primary')!.is_default).toBe(true);
    expect(useSyncStore.getState().pendingChanges).toBe(false);
  });

  it('pulls finance rows from the server and links expenses', async () => {
    server.finance = true;
    server.put('accounts', {
      id: 'srvacc', name: 'JazzCash', kind: 'wallet', icon: 'phone', color: '#C79BDA', opening_balance: 900,
      balance_start_at: 1, is_default: false, archived: false, sort_order: 2, created_at: 1, deleted_at: null,
    });
    server.put('incomes', { id: 'srvinc', account_id: 'srvacc', amount: 4200, category: 'Gift', note: null, occurred_at: 5, source: 'manual', created_at: 5, deleted_at: null });
    startSync();
    await syncNow();
    const acc = (await localRows('accounts')).find((r) => r.id === 'srvacc');
    expect(acc.name).toBe('JazzCash');
    expect(acc.isDefault).toBe(false);
    expect((await localRows('incomes'))[0].amount).toBe(4200);
  });

  it('keeps finance tombstones until the server accepts them', async () => {
    await seedLocal();
    await ensureDefaultAccount(1000);
    const extra = await createAccount({ name: 'Temp', kind: 'other' });
    server.finance = true;
    startSync();
    await syncNow();
    expect(server.live('accounts').map((r) => r.id)).toContain(extra.id);

    server.finance = false;
    await moveAccountToBin(extra.id);
    await permanentlyDeleteAccount(extra.id);
    await syncNow();
    expect(useSyncStore.getState().status).toBe('synced');
    expect(server.live('accounts').map((r) => r.id)).toContain(extra.id);

    server.finance = true;
    await syncNow();
    expect(server.live('accounts').map((r) => r.id)).not.toContain(extra.id);
    expect(server.live('accounts').map((r) => r.id)).toContain('primary');
  });

  it('a real finance server error is reported instead of being swallowed', async () => {
    await seedLocal();
    await ensureDefaultAccount(1000);
    server.finance = true;
    const original = server.rpc.bind(server);
    server.rpc = async (name: string, args: any) =>
      name === 'push_finance_changes' ? { data: null, error: { code: '22023', message: 'sync: field kind is required' } } : original(name, args);
    startSync();
    await syncNow();
    expect(useSyncStore.getState().status).toBe('error');
    const e = await createAccount({ name: 'Later', kind: 'cash' });
    expect(e.id).toBeTruthy();
  });

  it('expense links sync with a deterministic id', async () => {
    server.finance = true;
    await seedLocal();
    await ensureDefaultAccount(1000);
    const exp = (await localRows('expenses'))[0];
    await setExpenseAccount(exp.id, 'primary', 5);
    startSync();
    await syncNow();
    expect(server.live('expense_accounts')).toEqual([expect.objectContaining({ id: exp.id, expense_id: exp.id, account_id: 'primary' })]);
  });
});
