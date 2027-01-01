jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});
jest.mock('../lib/supabase', () => ({ isLocalAuth: false, supabase: {}, auth: {} }));
jest.mock('../lib/sync/connectivity', () => ({ isOnline: jest.fn(async () => true) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { database } from '../db/index';
import {
  clearExpenseAccount,
  createAccount,
  createTransfer,
  ensureDefaultAccount,
  permanentlyDeleteTransfer,
  setExpenseAccount,
} from '../db/repositories/accounts';
import { createExpense, moveExpenseToBin, restoreExpense } from '../db/repositories/expenses';
import { addGoalEntry, createGoal, markGoalBought, permanentlyDeleteGoal } from '../db/repositories/goals';
import { createIncome, permanentlyDeleteIncome } from '../db/repositories/incomes';
import { createPerson } from '../db/repositories/people';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { personPayerRef } from '../lib/expensePayer';
import { mapLocalToServer, mapServerToLocal } from '../lib/sync/mapping';
import { __setSyncClientForTests, startSync, stopSync, syncNow } from '../lib/sync/syncEngine';
import { countPendingChanges, isFinanceSyncAvailable, runSync } from '../lib/sync/syncRunner';
import { FINANCE_TABLES, flushTombstones, loadTombstones } from '../lib/sync/tombstones';
import { netWorth, selectBalanceInputs, totalAvailable } from '../store/financeSelectors';
import { accountBalances } from '../lib/accountBalance';
import { hydrateFinance } from '../store/financeHydration';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSyncStore } from '../store/useSyncStore';

type Row = Record<string, any> & { id: string };
const CORE = ['expenses', 'people', 'transactions'];
const FIN = [...FINANCE_TABLES] as string[];

class FakeServer {
  rows: Record<string, Map<string, Row & { _ins: number; _upd: number; _del: number | null }>> = Object.fromEntries(
    [...CORE, ...FIN].map((t) => [t, new Map()]),
  );
  finance = true;
  missing: any = { code: 'PGRST205', message: 'Could not find the table public.accounts in the schema cache' };
  clock = 1000;
  calls: string[] = [];
  tick() {
    return ++this.clock;
  }
  async rpc(name: string, args: any) {
    this.calls.push(name);
    const isFinance = name.includes('finance');
    if (isFinance && !this.finance) return { data: null, error: this.missing };
    const tables = isFinance ? FIN : CORE;
    if (name.startsWith('pull')) {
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
    for (const t of tables) {
      const c = args.changes[t];
      for (const r of [...(c?.created ?? []), ...(c?.updated ?? [])]) {
        const existing = this.rows[t].get(r.id);
        const now = this.tick();
        this.rows[t].set(r.id, { ...existing, ...r, _ins: existing?._ins ?? now, _upd: now, _del: null } as any);
      }
      for (const id of c?.deleted ?? []) {
        const row = this.rows[t].get(id);
        if (row) row._del = this.tick();
      }
    }
    return { data: null, error: null };
  }
  live(t: string) {
    return [...this.rows[t].values()].filter((r) => r._del === null);
  }
}

const DAY = 86400000;
const T0 = new Date(2026, 5, 1, 9).getTime();
const at = (d: number) => new Date(T0 + d * DAY);
const NOW = T0 + 90 * DAY;

async function wipe() {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
}
async function refresh() {
  useAccountsStore.setState({ accounts: [], transfers: [], links: new Map(), hydrated: false });
  useIncomeStore.setState({ incomes: [], hydrated: false });
  useGoalsStore.setState({ goals: [], entries: [], hydrated: false });
  useExpensesStore.setState({ expenses: [], hydrated: false });
  await useExpensesStore.getState().hydrate();
  await hydrateFinance();
}
const figures = () => ({
  balances: Object.fromEntries(accountBalances(selectBalanceInputs(), NOW)),
  available: totalAvailable(NOW),
  netWorth: netWorth(NOW),
});

async function world() {
  await ensureDefaultAccount(T0);
  const hbl = await createAccount({ name: 'HBL', kind: 'bank', openingBalance: 25000000, balanceStartAt: T0 });
  const jazz = await createAccount({ name: 'JazzCash', kind: 'wallet', openingBalance: -24950, balanceStartAt: T0 });
  const e = await createExpense({ note: 'rent', category: 'Rent', amount: -3500000, occurredAt: at(2), source: 'manual' }, at(2));
  await createExpense({ note: 'tea', category: 'Food', amount: -5050, occurredAt: at(2), source: 'manual' }, at(2));
  await setExpenseAccount(e.id, hbl.id, at(2).getTime());
  const salary = await createIncome({ accountId: hbl.id, amount: 15000000, category: 'Salary', occurredAt: at(3) });
  const t = await createTransfer({ fromAccountId: hbl.id, toAccountId: jazz.id, amount: 500000, occurredAt: at(4) });
  const goal = await createGoal({ name: 'Bike', icon: 'car', color: '#E3B35E', targetAmount: 15000000, targetDate: at(200) });
  await addGoalEntry(goal.id, { accountId: hbl.id, kind: 'deposit', amount: 4000000, occurredAt: at(5) });
  const phone = await createGoal({ name: 'Phone', icon: 'phone', color: '#fff', targetAmount: 100 });
  await addGoalEntry(phone.id, { accountId: jazz.id, kind: 'deposit', amount: 100, occurredAt: at(6) });
  await markGoalBought(phone.id, { accountId: jazz.id, price: 150, createExpense: true, category: 'Other', occurredAt: at(7) });
  return { hbl, jazz, expense: e, salary, transfer: t, goal };
}

beforeEach(async () => {
  stopSync();
  __setSyncClientForTests(null);
  await wipe();
  useSyncStore.getState().reset();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  stopSync();
  __setSyncClientForTests(null);
  jest.restoreAllMocks();
});

describe('QA finance sync: mapping round trip', () => {
  it('every finance table survives local -> server -> local unchanged', async () => {
    await world();
    for (const table of FIN) {
      const raws = (await database.get(table).query().fetch()).map((r: any) => ({ ...r._raw }));
      expect(raws.length).toBeGreaterThan(0);
      const server = mapLocalToServer({ [table]: { created: raws } }, {}, [table as any]);
      const withUser = server[table].created.map((r) => ({ ...r, user_id: 'u1', server_created_at: 'x' }));
      const back = mapServerToLocal({ [table]: { updated: withUser } }, [table as any])[table].updated!;
      const cols = Object.keys(server[table].created[0]).filter((c) => c !== 'id');
      for (const raw of raws) {
        const row = back.find((r) => r.id === raw.id)!;
        expect(row).not.toHaveProperty('user_id');
        for (const c of cols) {
          const local = raw[c] === '' && c.endsWith('_at') ? null : raw[c];
          expect([c, row[c]]).toEqual([c, local === undefined ? null : local]);
        }
      }
    }
  });

  it('server strings, floats and nulls coerce to safe integers', () => {
    const back = mapServerToLocal(
      {
        incomes: {
          created: [{ id: 'i', account_id: 'a', amount: '24950', category: null, occurred_at: 1.6, source: '', created_at: '5', deleted_at: 0 }],
        },
        transfers: { created: [{ id: 't', from_account_id: 'a', to_account_id: 'b', amount: 99999999990000.4, occurred_at: 1, created_at: 1 }] },
      },
      ['incomes', 'transfers'] as any,
    );
    expect(back.incomes.created![0]).toMatchObject({ amount: 24950, category: 'Other', occurred_at: 2, source: 'manual', created_at: 5, deleted_at: null });
    expect(back.transfers.created![0].amount).toBe(99999999990000);
  });
});

describe('QA finance sync: device to device', () => {
  it('a second device pulling from the server sees the same balances, Available and net worth', async () => {
    const server = new FakeServer();
    await world();
    await refresh();
    const before = figures();
    await runSync(database, server as any);
    for (const t of FIN) expect(server.live(t).length).toBe((await database.get(t).query().fetchCount()));

    await wipe();
    await runSync(database, server as any);
    await refresh();
    expect(figures()).toEqual(before);
    expect(useAccountsStore.getState().accounts.filter((a) => a.isDefault)).toHaveLength(1);
    expect(await countPendingChanges(database)).toBe(0);
  });

  it('a new device that seeds its own Primary merges with the server Primary instead of duplicating', async () => {
    const server = new FakeServer();
    await world();
    await runSync(database, server as any);
    await wipe();
    await ensureDefaultAccount(NOW);
    await runSync(database, server as any);
    await refresh();
    const primaries = useAccountsStore.getState().accounts.filter((a) => a.id === PRIMARY_ACCOUNT_ID);
    expect(primaries).toHaveLength(1);
    expect(useAccountsStore.getState().accounts).toHaveLength(3);
  });
});

describe('QA finance sync: tombstones and missing tables', () => {
  it('permanently deleted finance rows reach the server as deletions', async () => {
    const server = new FakeServer();
    __setSyncClientForTests(server as any);
    const w = await world();
    startSync();
    await syncNow();
    expect(server.live('incomes')).toHaveLength(1);
    await permanentlyDeleteIncome(w.salary.id);
    await permanentlyDeleteTransfer(w.transfer.id);
    await permanentlyDeleteGoal(w.goal.id);
    await clearExpenseAccount(w.expense.id);
    await flushTombstones();
    const stored = await loadTombstones(database);
    expect(stored.incomes).toEqual([w.salary.id]);
    expect(stored.transfers).toEqual([w.transfer.id]);
    expect(stored.goals).toEqual([w.goal.id]);
    expect(stored.goal_entries).toHaveLength(1);
    expect(stored.expense_accounts).toEqual([w.expense.id]);
    await syncNow();
    expect(server.live('incomes')).toHaveLength(0);
    expect(server.live('transfers')).toHaveLength(0);
    expect(server.live('goals').map((g) => g.id)).not.toContain(w.goal.id);
    expect(server.live('goal_entries').some((e) => e.goal_id === w.goal.id)).toBe(false);
    expect(server.live('expense_accounts').map((l) => l.id)).not.toContain(w.expense.id);
    const after = await loadTombstones(database);
    for (const t of FIN) expect(after[t as keyof typeof after]).toEqual([]);
  });

  it.each([
    { code: 'PGRST202', message: 'Could not find the function public.pull_finance_changes(last_pulled_at) in the schema cache' },
    { code: 'PGRST205', message: 'Could not find the table public.goal_entries in the schema cache' },
    { code: '42P01', message: 'relation "public.transfers" does not exist' },
    { code: '42883', message: 'function push_finance_changes(jsonb) does not exist' },
    { status: 404, message: 'Not Found' },
  ])('skips finance silently when the server reports %o and keeps rows pending', async (missing) => {
    const server = new FakeServer();
    server.finance = false;
    server.missing = missing;
    __setSyncClientForTests(server as any);
    await world();
    startSync();
    await syncNow();
    expect(useSyncStore.getState().status).toBe('synced');
    expect(isFinanceSyncAvailable()).toBe(false);
    expect(server.live('expenses')).toHaveLength(3);
    for (const t of FIN) expect(server.live(t)).toHaveLength(0);
    expect(useSyncStore.getState().pendingChanges).toBe(false);
    server.finance = true;
    await syncNow();
    expect(server.live('accounts')).toHaveLength(3);
    expect(server.live('goal_entries')).toHaveLength(3);
    expect(server.live('expense_accounts')).toHaveLength(2);
  });
});

describe('QA finance sync: expenses paid by a person', () => {
  const ledger = async () =>
    (await database.get('transactions').query().fetch()).map((r) => r.id);

  async function paidExpense() {
    await ensureDefaultAccount(T0);
    const person = await createPerson('Areesh');
    const expense = await createExpense({ note: 'food', category: 'Food', amount: -50000, occurredAt: at(1), source: 'manual' }, at(1));
    await setExpenseAccount(expense.id, personPayerRef(person.id));
    return expense.id;
  }

  it('keeps the restored entry after its deletion was already synced', async () => {
    const server = new FakeServer();
    __setSyncClientForTests(server as any);
    const id = await paidExpense();
    startSync();
    await syncNow();
    expect(server.live('transactions').map((r) => r.id)).toEqual([id]);
    await moveExpenseToBin(id);
    await syncNow();
    expect(server.live('transactions')).toEqual([]);
    await restoreExpense(id);
    await syncNow();
    await syncNow();
    expect(await ledger()).toEqual([id]);
    expect(server.live('transactions').map((r) => r.id)).toEqual([id]);
  });

  it('keeps the entry when the expense is restored before the deletion syncs', async () => {
    const server = new FakeServer();
    __setSyncClientForTests(server as any);
    const id = await paidExpense();
    startSync();
    await syncNow();
    await moveExpenseToBin(id);
    await restoreExpense(id);
    await syncNow();
    expect(await ledger()).toEqual([id]);
    expect(server.live('transactions').map((r) => r.id)).toEqual([id]);
  });

  it('still applies a deletion made on another device', async () => {
    const server = new FakeServer();
    const id = await paidExpense();
    await runSync(database, server as any);
    server.rows.transactions.get(id)!._del = server.tick();
    await runSync(database, server as any);
    expect(await ledger()).toEqual([]);
  });
});
