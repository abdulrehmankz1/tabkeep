import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({
    schema: sch,
    migrations: mig,
    useWebWorker: false,
    useIncrementalIndexedDB: false,
  });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});

let mockPicked: { canceled: boolean; result?: { text: () => Promise<string> } } = { canceled: true };
jest.mock('expo-file-system', () => ({
  File: class {
    static pickFileAsync: jest.Mock = jest.fn(async () => mockPicked);
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import {
  createAccount,
  createTransfer,
  ensureDefaultAccount,
  fetchAllExpenseLinks,
  moveTransferToBin,
  restoreTransfer,
  setAccountArchived,
  setDefaultAccount,
  setExpenseAccount,
} from '../db/repositories/accounts';
import { createExpense, fetchAllExpenses } from '../db/repositories/expenses';
import {
  addGoalEntry,
  createGoal,
  deleteGoalEntry,
  markGoalBought,
  moveGoalToBin,
  restoreGoal,
  restoreGoalEntry,
  undoGoalBought,
} from '../db/repositories/goals';
import { createIncome, moveIncomeToBin, restoreIncome } from '../db/repositories/incomes';
import { accountActivity } from '../lib/accountActivity';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { createBackupPayload, importBackup } from '../lib/backup';
import { isValidBackupPayload } from '../lib/backupPayload';
import { groupCategoryTotals } from '../lib/categories';
import { expensesToCsv } from '../lib/csvExport';
import { dailyAverageBreakdown } from '../lib/dailySpend';
import { goalHeld } from '../lib/goalProgress';
import {
  balanceByAccount,
  goalProgress,
  netWorth,
  selectBalanceInputs,
  totalAvailable,
} from '../store/financeSelectors';
import { hydrateFinance } from '../store/financeHydration';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';

const DAY = 86400000;
const T0 = new Date(2026, 5, 1, 9).getTime();
const at = (days: number) => new Date(T0 + days * DAY);
const NOW = T0 + 60 * DAY;

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  useAccountsStore.setState({ accounts: [], transfers: [], links: new Map(), hydrated: false });
  useIncomeStore.setState({ incomes: [], hydrated: false });
  useGoalsStore.setState({ goals: [], entries: [], hydrated: false });
  useExpensesStore.setState({ expenses: [], hydrated: false });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

async function refresh() {
  await useExpensesStore.getState().hydrate();
  await hydrateFinance();
}

async function world() {
  await ensureDefaultAccount(T0);
  const hbl = await createAccount({ name: 'HBL', kind: 'bank', openingBalance: 25000000, balanceStartAt: T0 });
  const jazz = await createAccount({ name: 'JazzCash', kind: 'wallet', openingBalance: 300050, balanceStartAt: T0 });
  const savings = await createAccount({ name: 'Savings', kind: 'savings', balanceStartAt: T0 });
  const old = await createExpense(
    { note: 'before accounts', category: 'Food', amount: -77700, occurredAt: at(-3), source: 'manual' },
    at(-3),
  );
  const lunch = await createExpense(
    { note: 'lunch', category: 'Food', amount: -85050, occurredAt: at(1), source: 'manual' },
    at(1),
  );
  const rent = await createExpense(
    { note: 'rent', category: 'Rent', amount: -3500000, occurredAt: at(2), source: 'manual' },
    at(2),
  );
  await setExpenseAccount(lunch.id, PRIMARY_ACCOUNT_ID, at(1).getTime());
  await setExpenseAccount(rent.id, hbl.id, at(2).getTime());
  const salary = await createIncome({ accountId: hbl.id, amount: 15000000, category: 'Salary', occurredAt: at(3) });
  const atm = await createTransfer({ fromAccountId: hbl.id, toAccountId: PRIMARY_ACCOUNT_ID, amount: 2000000, occurredAt: at(4) });
  const fund = await createTransfer({ fromAccountId: hbl.id, toAccountId: savings.id, amount: 5000000, occurredAt: at(5) });
  const bike = await createGoal({ name: 'Bike', icon: 'car', color: '#E3B35E', targetAmount: 15000000 }, at(5));
  const d1 = await addGoalEntry(bike.id, { accountId: savings.id, kind: 'deposit', amount: 4000000, occurredAt: at(6) });
  const d2 = await addGoalEntry(bike.id, { accountId: jazz.id, kind: 'deposit', amount: 24950, occurredAt: at(7) });
  await refresh();
  return { hbl, jazz, savings, old, lunch, rent, salary, atm, fund, bike, d1, d2 };
}

const snapshot = (ids: string[]) => ({
  balances: Object.fromEntries(ids.map((id) => [id, balanceByAccount(id, NOW)])),
  available: totalAvailable(NOW),
  netWorth: netWorth(NOW),
});

function spendViews() {
  const expenses = useExpensesStore.getState().expenses;
  return {
    count: expenses.length,
    spent: expenses.filter((e) => !e.deletedAt).reduce((s, e) => s + Math.abs(e.amount), 0),
    categories: groupCategoryTotals(expenses.filter((e) => !e.deletedAt)),
    daily: dailyAverageBreakdown(expenses, '2026-06-15'),
    csv: expensesToCsv(expenses),
  };
}

describe('QA finance DB: realistic world', () => {
  it('balances, Available and net worth follow the rules end to end', async () => {
    const w = await world();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    expect(snapshot(ids)).toEqual({
      balances: {
        [PRIMARY_ACCOUNT_ID]: -85050 + 2000000,
        [w.hbl.id]: 25000000 - 3500000 + 15000000 - 2000000 - 5000000,
        [w.jazz.id]: 300050 - 24950,
        [w.savings.id]: 5000000 - 4000000,
      },
      available: 25300050 + 15000000 - 85050 - 3500000 - 4024950,
      netWorth: 25300050 + 15000000 - 85050 - 3500000,
    });
  });

  it('income, transfers and goal deposits never change Spent, categories, daily average or CSV', async () => {
    const w = await world();
    const before = spendViews();
    await createIncome({ accountId: w.jazz.id, amount: 999999, category: 'Gift', occurredAt: at(8) });
    await createTransfer({ fromAccountId: w.jazz.id, toAccountId: w.hbl.id, amount: 1, occurredAt: at(8) });
    await addGoalEntry(w.bike.id, { accountId: w.hbl.id, kind: 'deposit', amount: 123456, occurredAt: at(8) });
    await addGoalEntry(w.bike.id, { accountId: w.hbl.id, kind: 'withdraw', amount: 23456, occurredAt: at(9) });
    await refresh();
    expect(spendViews()).toEqual(before);
    expect(await fetchAllExpenses()).toHaveLength(3);
  });

  it('transfers keep Available and net worth while moving the exact amount', async () => {
    const w = await world();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    await createTransfer({ fromAccountId: w.jazz.id, toAccountId: w.savings.id, amount: 249950, occurredAt: at(10) });
    await refresh();
    const after = snapshot(ids);
    expect(after.available).toBe(before.available);
    expect(after.netWorth).toBe(before.netWorth);
    expect(after.balances[w.jazz.id]).toBe(before.balances[w.jazz.id] - 249950);
    expect(after.balances[w.savings.id]).toBe(before.balances[w.savings.id] + 249950);
  });

  it('deposit then withdraw of the same amount returns every figure to the start', async () => {
    const w = await world();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    await addGoalEntry(w.bike.id, { accountId: w.hbl.id, kind: 'deposit', amount: 1, occurredAt: at(10) });
    await refresh();
    expect(snapshot(ids).available).toBe(before.available - 1);
    expect(snapshot(ids).netWorth).toBe(before.netWorth);
    await addGoalEntry(w.bike.id, { accountId: w.hbl.id, kind: 'withdraw', amount: 1, occurredAt: at(11) });
    await refresh();
    expect(snapshot(ids)).toEqual(before);
  });

  it('withdrawing more than the pot holds is refused', async () => {
    const w = await world();
    await expect(
      addGoalEntry(w.bike.id, { accountId: w.hbl.id, kind: 'withdraw', amount: 4024951, occurredAt: at(10) }),
    ).rejects.toThrow();
  });

  it('every delete is undone exactly by its restore', async () => {
    const w = await world();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    await moveIncomeToBin(w.salary.id);
    await moveTransferToBin(w.fund.id);
    await deleteGoalEntry(w.d2.id);
    await moveGoalToBin(w.bike.id);
    await refresh();
    const mid = snapshot(ids);
    expect(mid.balances[w.hbl.id]).toBe(before.balances[w.hbl.id] - 15000000 + 5000000);
    expect(mid.balances[w.savings.id]).toBe(0);
    expect(mid.netWorth).toBe(before.netWorth - 15000000);
    await restoreGoal(w.bike.id);
    await restoreGoalEntry(w.d2.id);
    await restoreTransfer(w.fund.id);
    await restoreIncome(w.salary.id);
    await refresh();
    expect(snapshot(ids)).toEqual(before);
  });

  it('a binned expense leaves both Spent and the account balance', async () => {
    const w = await world();
    const hbl0 = balanceByAccount(w.hbl.id, NOW);
    await useExpensesStore.getState().moveToBin(w.rent.id);
    await refresh();
    expect(balanceByAccount(w.hbl.id, NOW)).toBe(hbl0 + 3500000);
    expect(spendViews().spent).toBe(77700 + 85050);
  });

  it('archiving keeps the history and own balance but leaves Available; unarchive restores it', async () => {
    const w = await world();
    const avail = totalAvailable(NOW);
    const jazzBal = balanceByAccount(w.jazz.id, NOW);
    await setAccountArchived(w.jazz.id, true);
    await refresh();
    expect(totalAvailable(NOW)).toBe(avail - jazzBal);
    expect(balanceByAccount(w.jazz.id, NOW)).toBe(jazzBal);
    const history = accountActivity(w.jazz.id, selectBalanceInputs());
    expect(history.map((h) => h.kind)).toEqual(['goalDeposit']);
    await setAccountArchived(w.jazz.id, false);
    await refresh();
    expect(totalAvailable(NOW)).toBe(avail);
  });

  it('an expense from before the accounts existed never changes a balance', async () => {
    const w = await world();
    expect(accountActivity(PRIMARY_ACCOUNT_ID, selectBalanceInputs()).some((a) => a.id === w.old.id)).toBe(false);
  });

  it('changing the default account does not move expenses that were linked when saved', async () => {
    const w = await world();
    const primary0 = balanceByAccount(PRIMARY_ACCOUNT_ID, NOW);
    const hbl0 = balanceByAccount(w.hbl.id, NOW);
    await setDefaultAccount(w.hbl.id);
    await refresh();
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, NOW)).toBe(primary0);
    expect(balanceByAccount(w.hbl.id, NOW)).toBe(hbl0);
  });
});

describe('QA finance DB: unlinked expenses follow the default account', () => {
  it('an unlinked expense moves when the default changes, a linked one stays', async () => {
    const w = await world();
    const scanned = await createExpense(
      { note: 'scan', category: 'Food', amount: -10000, occurredAt: at(12), source: 'ocr' },
      at(12),
    );
    await refresh();
    const primary0 = balanceByAccount(PRIMARY_ACCOUNT_ID, NOW);
    const hbl0 = balanceByAccount(w.hbl.id, NOW);
    await setDefaultAccount(w.hbl.id);
    await refresh();
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, NOW)).toBe(primary0 + 10000);
    expect(balanceByAccount(w.hbl.id, NOW)).toBe(hbl0 - 10000);
    await setExpenseAccount(scanned.id, PRIMARY_ACCOUNT_ID);
    await setDefaultAccount(w.jazz.id);
    await refresh();
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, NOW)).toBe(primary0);
    expect(balanceByAccount(w.hbl.id, NOW)).toBe(hbl0);
  });
});

describe('QA finance DB: mark as bought', () => {
  it('with an expense: pot to 0, account pays the price, Spent rises; undo returns every figure', async () => {
    const w = await world();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    const spent0 = spendViews().spent;
    const res = await markGoalBought(
      w.bike.id,
      { accountId: w.hbl.id, price: 14500000, createExpense: true, category: 'Transport', occurredAt: at(20) },
      at(20),
    );
    await refresh();
    const after = snapshot(ids);
    expect(after.balances[w.hbl.id]).toBe(before.balances[w.hbl.id] + 4024950 - 14500000);
    expect(after.netWorth).toBe(before.netWorth - 14500000);
    expect(goalHeld(useGoalsStore.getState().entries)).toBe(0);
    expect(spendViews().spent).toBe(spent0 + 14500000);
    expect(goalProgress(w.bike.id, NOW)).toMatchObject({ isCompleted: true, saved: 4024950 });
    const links = await fetchAllExpenseLinks();
    expect(links.find((l) => l.expenseId === res.expenseId)?.accountId).toBe(w.hbl.id);

    await undoGoalBought(w.bike.id, res.expenseId);
    await refresh();
    expect(snapshot(ids)).toEqual(before);
    expect(spendViews().spent).toBe(spent0);
    expect(await fetchAllExpenseLinks()).toHaveLength(2);
  });

  it('without an expense: the pot returns to the chosen account, Spent unchanged; undo returns every figure', async () => {
    const w = await world();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    const spent0 = spendViews();
    const res = await markGoalBought(
      w.bike.id,
      { accountId: PRIMARY_ACCOUNT_ID, price: 0, createExpense: false, category: '', occurredAt: at(20) },
      at(20),
    );
    expect(res.expenseId).toBeUndefined();
    await refresh();
    const after = snapshot(ids);
    expect(after.balances[PRIMARY_ACCOUNT_ID]).toBe(before.balances[PRIMARY_ACCOUNT_ID] + 4024950);
    expect(after.netWorth).toBe(before.netWorth);
    expect(spendViews()).toEqual(spent0);
    await undoGoalBought(w.bike.id, undefined);
    await refresh();
    expect(snapshot(ids)).toEqual(before);
  });

  it('a goal with nothing saved can be bought; only the expense moves money', async () => {
    await ensureDefaultAccount(T0);
    const g = await createGoal({ name: 'Phone', icon: 'phone', color: '#fff', targetAmount: 1 });
    await refresh();
    const before = totalAvailable(NOW);
    const res = await markGoalBought(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      price: 1,
      createExpense: true,
      category: 'Other',
      occurredAt: at(1),
    });
    expect(res.purchaseEntryId).toBeUndefined();
    await refresh();
    expect(totalAvailable(NOW)).toBe(before - 1);
  });
});

describe('QA finance DB: backup round trip', () => {
  const stripVolatile = (p: Awaited<ReturnType<typeof createBackupPayload>>) => ({
    ...p,
    createdAt: 'x',
    expenses: [...p.expenses].sort((a, b) => (a.note ?? '').localeCompare(b.note ?? '')),
    accounts: [...(p.accounts ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    transfers: [...(p.transfers ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    incomes: [...(p.incomes ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    goals: [...(p.goals ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    goalEntries: [...(p.goalEntries ?? [])]
      .map((e) => ({ ...e, expenseId: undefined }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });

  it('export then import into a fresh device gives identical data and figures', async () => {
    const w = await world();
    await moveIncomeToBin((await createIncome({ accountId: w.jazz.id, amount: 1, category: 'x', occurredAt: at(9) })).id);
    await setAccountArchived(w.jazz.id, true);
    const phone = await createGoal({ name: 'Phone', icon: 'phone', color: '#fff', targetAmount: 100 });
    await addGoalEntry(phone.id, { accountId: w.hbl.id, kind: 'deposit', amount: 100, occurredAt: at(9) });
    await markGoalBought(phone.id, { accountId: w.hbl.id, price: 150, createExpense: true, category: 'Other', occurredAt: at(10) });
    await refresh();
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    const spent = spendViews();
    const backup = JSON.parse(JSON.stringify(await createBackupPayload()));
    expect(isValidBackupPayload(backup)).toBe(true);

    await database.write(() => database.unsafeResetDatabase());
    await ensureDefaultAccount(NOW);
    mockPicked = { canceled: false, result: { text: async () => JSON.stringify(backup) } };
    expect(await importBackup()).toBe('restored');
    await refresh();

    expect(snapshot(ids)).toEqual(before);
    const again = spendViews();
    expect({ ...again, csv: undefined }).toEqual({ ...spent, csv: undefined });
    expect(again.csv.split('\n').sort()).toEqual(spent.csv.split('\n').sort());
    const second = JSON.parse(JSON.stringify(await createBackupPayload()));
    expect(stripVolatile(second)).toEqual(stripVolatile(backup));
  });

  it('importing the same backup twice is idempotent', async () => {
    const w = await world();
    const backup = JSON.stringify(await createBackupPayload());
    const ids = [PRIMARY_ACCOUNT_ID, w.hbl.id, w.jazz.id, w.savings.id];
    const before = snapshot(ids);
    mockPicked = { canceled: false, result: { text: async () => backup } };
    await importBackup();
    await importBackup();
    await refresh();
    expect(snapshot(ids)).toEqual(before);
    expect(useAccountsStore.getState().accounts).toHaveLength(4);
    expect(useAccountsStore.getState().accounts.filter((a) => a.isDefault)).toHaveLength(1);
    expect(await fetchAllExpenseLinks()).toHaveLength(2);
  });

  it('v1 and v2 backups (no finance tables) still import and keep the current accounts', async () => {
    const w = await world();
    for (const version of [1, 2]) {
      const old = {
        version,
        createdAt: '2026-01-01T00:00:00.000Z',
        expenses: [
          { amount: -24950, category: 'Food', occurredAt: at(30).toISOString(), source: 'manual', createdAt: at(30).toISOString() },
        ],
        people: [],
        settings: { currencyCode: 'PKR', themePreference: 'dark' },
      };
      expect(isValidBackupPayload(old)).toBe(true);
      mockPicked = { canceled: false, result: { text: async () => JSON.stringify(old) } };
      expect(await importBackup()).toBe('restored');
      await refresh();
      expect(useAccountsStore.getState().accounts).toHaveLength(4);
      expect(useIncomeStore.getState().incomes).toHaveLength(1);
      expect(useExpensesStore.getState().expenses.map((e) => e.amount)).toEqual([-24950]);
      expect(balanceByAccount(w.hbl.id, NOW)).toBe(25000000 + 15000000 - 2000000 - 5000000);
      expect(balanceByAccount(PRIMARY_ACCOUNT_ID, NOW)).toBe(2000000 - 24950);
    }
  });

  it('rejects finance rows with fractional or non-positive paisas', () => {
    const base = { version: 3, createdAt: 'x', expenses: [], people: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } };
    const income = { id: 'i', accountId: 'a', category: 'x', occurredAt: 1, createdAt: 1 };
    expect(isValidBackupPayload({ ...base, incomes: [{ ...income, amount: 249.5 }] })).toBe(false);
    expect(isValidBackupPayload({ ...base, incomes: [{ ...income, amount: -1 }] })).toBe(false);
    expect(isValidBackupPayload({ ...base, incomes: [{ ...income, amount: 1 }] })).toBe(true);
    const account = { id: 'a', name: 'A', kind: 'cash', balanceStartAt: 0, isDefault: true, archived: false, createdAt: 0 };
    expect(isValidBackupPayload({ ...base, accounts: [{ ...account, openingBalance: -500 }] })).toBe(true);
    expect(isValidBackupPayload({ ...base, accounts: [{ ...account, openingBalance: 0.5 }] })).toBe(false);
  });
});
