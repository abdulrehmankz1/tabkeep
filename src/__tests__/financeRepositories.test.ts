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

import { database } from '../db/index';
import {
  createAccount,
  createTransfer,
  ensureDefaultAccount,
  fetchAllAccounts,
  fetchAllAccountsRaw,
  fetchAllExpenseLinks,
  fetchAllTransfers,
  fetchAllTransfersRaw,
  moveAccountToBin,
  moveTransferToBin,
  permanentlyDeleteAccount,
  prepareReplaceAllAccounts,
  prepareReplaceExpenseLinks,
  pruneOrphanExpenseLinks,
  restoreAccount,
  restoreTransfer,
  setAccountArchived,
  setDefaultAccount,
  setExpenseAccount,
  updateAccount,
  updateTransfer,
} from '../db/repositories/accounts';
import { createExpense, permanentlyDeleteExpense } from '../db/repositories/expenses';
import {
  addGoalEntry,
  createGoal,
  deleteGoalEntry,
  fetchAllGoals,
  fetchAllGoalsRaw,
  markGoalBought,
  moveGoalToBin,
  prepareReplaceAllGoals,
  restoreGoal,
  restoreGoalEntry,
  undoGoalBought,
} from '../db/repositories/goals';
import {
  createIncome,
  fetchAllIncomes,
  fetchAllIncomesRaw,
  moveIncomeToBin,
  prepareReplaceAllIncomes,
  restoreIncome,
  updateIncome,
} from '../db/repositories/incomes';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { goalHeld, goalSaved } from '../lib/goalProgress';
import { balanceByAccount, netWorth, totalAvailable } from '../store/financeSelectors';
import { hydrateFinance } from '../store/financeHydration';
import { deleteAccountWithUndo, useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import {
  deleteGoalEntryWithUndo,
  markGoalBoughtWithUndo,
  useGoalsStore,
} from '../store/useGoalsStore';
import { deleteIncomeWithUndo, useIncomeStore } from '../store/useIncomeStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const T0 = new Date(2026, 5, 1, 9).getTime();
const at = (days: number) => new Date(T0 + days * 86400000);

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  useAccountsStore.setState({ accounts: [], transfers: [], links: new Map(), hydrated: false });
  useIncomeStore.setState({ incomes: [], hydrated: false });
  useGoalsStore.setState({ goals: [], entries: [], hydrated: false });
  useExpensesStore.setState({ expenses: [], hydrated: false });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  useSnackbarStore.getState().hide();
  jest.restoreAllMocks();
});

describe('default account seeding', () => {
  it('seeds Primary once and never again, even after hydrate runs twice', async () => {
    expect(await ensureDefaultAccount(T0)).toBe(true);
    expect(await ensureDefaultAccount(T0 + 1)).toBe(false);
    await hydrateFinance();
    await hydrateFinance();
    const accounts = await fetchAllAccounts();
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({
      id: PRIMARY_ACCOUNT_ID,
      name: 'Primary',
      isDefault: true,
      openingBalance: 0,
      balanceStartAt: T0,
    });
  });

  it('does not reseed when the user already has other accounts', async () => {
    await ensureDefaultAccount(T0);
    const savings = await createAccount({ name: 'Savings', kind: 'savings' });
    await moveAccountToBin(PRIMARY_ACCOUNT_ID);
    await permanentlyDeleteAccount(PRIMARY_ACCOUNT_ID);
    expect(await ensureDefaultAccount()).toBe(false);
    const accounts = await fetchAllAccounts();
    expect(accounts.map((a) => a.id)).toEqual([savings.id]);
    expect(accounts[0].isDefault).toBe(true);
  });

  it('a v3 user with old expenses opens with an unchanged Primary balance', async () => {
    useExpensesStore.setState({ expenses: [] });
    await createExpense(
      { note: 'old', category: 'Food', amount: -5000, occurredAt: at(-30), source: 'manual' },
      at(-30),
    );
    await useExpensesStore.getState().hydrate();
    await hydrateFinance();
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID)).toBe(0);
    expect(totalAvailable()).toBe(0);
  });
});

describe('accounts', () => {
  beforeEach(async () => {
    await ensureDefaultAccount(T0);
  });

  it('creates, renames and validates accounts', async () => {
    const jazz = await createAccount({
      name: '  Jazz  Cash ',
      kind: 'wallet',
      openingBalance: 25000,
    });
    expect(jazz).toMatchObject({
      name: 'Jazz Cash',
      kind: 'wallet',
      icon: 'phone',
      openingBalance: 25000,
      isDefault: false,
    });
    await expect(createAccount({ name: 'jazz cash', kind: 'cash' })).rejects.toThrow(
      /already exists/,
    );
    await expect(createAccount({ name: '', kind: 'cash' })).rejects.toThrow(/required/);
    await expect(createAccount({ name: 'X', kind: 'cash', openingBalance: 1.5 })).rejects.toThrow(
      /paisas/,
    );
    const renamed = await updateAccount(jazz.id, {
      name: 'JazzCash',
      icon: 'not-an-icon',
      color: '#nope',
    });
    expect(renamed).toMatchObject({ name: 'JazzCash', icon: 'phone', color: '#C79BDA' });
  });

  it('switches the default and keeps exactly one', async () => {
    const bank = await createAccount({ name: 'Bank', kind: 'bank', isDefault: true });
    let accounts = await fetchAllAccounts();
    expect(accounts.filter((a) => a.isDefault).map((a) => a.id)).toEqual([bank.id]);
    await setDefaultAccount(PRIMARY_ACCOUNT_ID);
    accounts = await fetchAllAccounts();
    expect(accounts.filter((a) => a.isDefault).map((a) => a.id)).toEqual([PRIMARY_ACCOUNT_ID]);
  });

  it('archiving or binning the default promotes another; the last account cannot go', async () => {
    await expect(moveAccountToBin(PRIMARY_ACCOUNT_ID)).rejects.toThrow(/at least one/);
    await expect(setAccountArchived(PRIMARY_ACCOUNT_ID, true)).rejects.toThrow(/at least one/);
    const daily = await createAccount({ name: 'Daily', kind: 'cash' });
    await setAccountArchived(PRIMARY_ACCOUNT_ID, true);
    let accounts = await fetchAllAccounts();
    expect(accounts.find((a) => a.id === daily.id)!.isDefault).toBe(true);
    await expect(moveAccountToBin(daily.id)).rejects.toThrow(/at least one/);
    await setAccountArchived(PRIMARY_ACCOUNT_ID, false);
    await moveAccountToBin(daily.id);
    accounts = await fetchAllAccounts();
    expect(accounts.find((a) => a.id === PRIMARY_ACCOUNT_ID)!.isDefault).toBe(true);
    await restoreAccount(daily.id);
    expect((await fetchAllAccounts()).find((a) => a.id === daily.id)!.deletedAt).toBeUndefined();
    await expect(permanentlyDeleteAccount(daily.id)).rejects.toThrow(/bin first/);
  });

  it('records transfers between two live accounts with soft delete', async () => {
    const bank = await createAccount({ name: 'Bank', kind: 'bank' });
    await expect(
      createTransfer({
        fromAccountId: bank.id,
        toAccountId: bank.id,
        amount: 5,
        occurredAt: at(1),
      }),
    ).rejects.toThrow(/different/);
    await expect(
      createTransfer({
        fromAccountId: bank.id,
        toAccountId: PRIMARY_ACCOUNT_ID,
        amount: 0,
        occurredAt: at(1),
      }),
    ).rejects.toThrow(/positive/);
    const t = await createTransfer({
      fromAccountId: PRIMARY_ACCOUNT_ID,
      toAccountId: bank.id,
      amount: 1000,
      note: ' atm ',
      occurredAt: at(1),
    });
    expect(t).toMatchObject({ amount: 1000, note: 'atm' });
    const edited = await updateTransfer(t.id, {
      fromAccountId: bank.id,
      toAccountId: PRIMARY_ACCOUNT_ID,
      amount: 700,
      occurredAt: at(2),
    });
    expect(edited).toMatchObject({ fromAccountId: bank.id, amount: 700 });
    await moveTransferToBin(t.id);
    expect((await fetchAllTransfers())[0].deletedAt).toBeGreaterThan(0);
    await restoreTransfer(t.id);
    expect((await fetchAllTransfers())[0].deletedAt).toBeUndefined();
  });

  it('links expenses to accounts with one upserted row per expense and prunes orphans', async () => {
    const bank = await createAccount({ name: 'Bank', kind: 'bank' });
    const e = await createExpense({
      note: 'fuel',
      category: 'Transport',
      amount: -2000,
      occurredAt: at(1),
      source: 'manual',
    });
    await setExpenseAccount(e.id, bank.id, T0 + 5);
    await setExpenseAccount(e.id, PRIMARY_ACCOUNT_ID, T0 + 6);
    expect(await fetchAllExpenseLinks()).toEqual([
      { expenseId: e.id, accountId: PRIMARY_ACCOUNT_ID, createdAt: T0 + 5 },
    ]);
    await expect(setExpenseAccount('nope', bank.id)).rejects.toThrow();
    await permanentlyDeleteExpense(e.id);
    expect(await pruneOrphanExpenseLinks()).toBe(1);
    expect(await fetchAllExpenseLinks()).toEqual([]);
  });
});

describe('income', () => {
  beforeEach(async () => {
    await ensureDefaultAccount(T0);
  });

  it('creates, edits, bins and restores income on an account', async () => {
    const bank = await createAccount({ name: 'Bank', kind: 'bank' });
    const i = await createIncome({
      accountId: PRIMARY_ACCOUNT_ID,
      amount: 150000,
      category: ' ',
      note: ' bonus ',
      occurredAt: at(1),
    });
    expect(i).toMatchObject({
      accountId: PRIMARY_ACCOUNT_ID,
      category: 'Other',
      note: 'bonus',
      source: 'manual',
    });
    await expect(
      createIncome({
        accountId: PRIMARY_ACCOUNT_ID,
        amount: -1,
        category: 'Salary',
        occurredAt: at(1),
      }),
    ).rejects.toThrow();
    await expect(
      createIncome({ accountId: 'missing', amount: 1, category: 'Salary', occurredAt: at(1) }),
    ).rejects.toThrow();
    const moved = await updateIncome(i.id, {
      accountId: bank.id,
      amount: 160000,
      category: 'Salary',
      occurredAt: at(2),
    });
    expect(moved).toMatchObject({ accountId: bank.id, amount: 160000, category: 'Salary' });
    await moveIncomeToBin(i.id, T0);
    expect((await fetchAllIncomes())[0].deletedAt).toBe(T0);
    await restoreIncome(i.id);
    expect((await fetchAllIncomes())[0].deletedAt).toBeUndefined();
  });

  it('store delete shows an undo that restores the income', async () => {
    await useAccountsStore.getState().hydrate();
    const id = await useIncomeStore
      .getState()
      .addIncome({
        accountId: PRIMARY_ACCOUNT_ID,
        amount: 500,
        category: 'Gift',
        occurredAt: at(1),
      });
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, T0 + 9e9)).toBe(500);
    expect(await deleteIncomeWithUndo(id)).toBe(true);
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, T0 + 9e9)).toBe(0);
    useSnackbarStore.getState().action();
    await new Promise((r) => setTimeout(r, 20));
    expect(useIncomeStore.getState().incomes[0].deletedAt).toBeUndefined();
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, T0 + 9e9)).toBe(500);
  });
});

describe('goals', () => {
  beforeEach(async () => {
    await ensureDefaultAccount(T0);
  });

  it('deposits and withdrawals move money between the pot and accounts', async () => {
    const bank = await createAccount({
      name: 'Bank',
      kind: 'bank',
      openingBalance: 100000,
      balanceStartAt: T0,
    });
    const g = await createGoal({
      name: 'Bike',
      icon: 'car',
      color: '#E3B35E',
      targetAmount: 200000,
    });
    await addGoalEntry(g.id, {
      accountId: bank.id,
      kind: 'deposit',
      amount: 60000,
      occurredAt: at(1),
    });
    await expect(
      addGoalEntry(g.id, {
        accountId: bank.id,
        kind: 'withdraw',
        amount: 60001,
        occurredAt: at(2),
      }),
    ).rejects.toThrow(/more than/);
    const w = await addGoalEntry(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'withdraw',
      amount: 10000,
      occurredAt: at(2),
    });
    const { entries } = await fetchAllGoals();
    expect(goalSaved(entries)).toBe(50000);
    await hydrateFinance();
    const now = T0 + 9e9;
    expect(balanceByAccount(bank.id, now)).toBe(40000);
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, now)).toBe(10000);
    expect(totalAvailable(now)).toBe(50000);
    expect(netWorth(now)).toBe(100000);
    await deleteGoalEntry(w.id);
    await restoreGoalEntry(w.id);
    expect(goalSaved((await fetchAllGoals()).entries)).toBe(50000);
  });

  it('refuses to delete a deposit that a later withdrawal depends on', async () => {
    const g = await createGoal({
      name: 'Phone',
      icon: 'phone',
      color: '#8FB3E0',
      targetAmount: 1000,
    });
    const d = await addGoalEntry(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 500,
      occurredAt: at(1),
    });
    await addGoalEntry(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'withdraw',
      amount: 400,
      occurredAt: at(2),
    });
    await expect(deleteGoalEntry(d.id)).rejects.toThrow(/later withdrawal/);
  });

  it('mark as bought releases the pot, creates a linked expense, and undo reverts it all', async () => {
    const g = await createGoal({
      name: 'Laptop',
      icon: 'briefcase',
      color: '#8FB3E0',
      targetAmount: 300000,
    });
    await addGoalEntry(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 250000,
      occurredAt: at(1),
    });
    const result = await markGoalBought(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      price: 280000,
      createExpense: true,
      category: 'Bills',
      occurredAt: at(3),
    });
    expect(result.expenseId).toBeDefined();
    const { goals, entries } = await fetchAllGoals();
    expect(goals[0].status).toBe('completed');
    expect(goalHeld(entries)).toBe(0);
    expect(goalSaved(entries)).toBe(250000);
    expect(await fetchAllExpenseLinks()).toEqual([
      expect.objectContaining({ expenseId: result.expenseId, accountId: PRIMARY_ACCOUNT_ID }),
    ]);
    await useExpensesStore.getState().hydrate();
    await hydrateFinance();
    const now = T0 + 9e9;
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, now)).toBe(-250000 + 250000 - 280000);
    expect(netWorth(now)).toBe(-280000);

    await undoGoalBought(g.id, result.expenseId);
    await useExpensesStore.getState().hydrate();
    await hydrateFinance();
    expect(useGoalsStore.getState().goals[0].status).toBe('active');
    expect(useExpensesStore.getState().expenses).toHaveLength(0);
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, now)).toBe(-250000);
    expect(netWorth(now)).toBe(0);
  });

  it('mark as bought without an expense only releases the pot', async () => {
    const g = await createGoal({
      name: 'Trip',
      icon: 'plane',
      color: '#69CDB7',
      targetAmount: 1000,
    });
    await addGoalEntry(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 700,
      occurredAt: at(1),
    });
    const r = await markGoalBought(g.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      price: 0,
      createExpense: false,
      category: 'Other',
      occurredAt: at(2),
    });
    expect(r.expenseId).toBeUndefined();
    await hydrateFinance();
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID, T0 + 9e9)).toBe(0);
  });

  it('store helpers show undo for entry deletes and purchases', async () => {
    await hydrateFinance();
    const id = await useGoalsStore
      .getState()
      .addGoal({ name: 'Bag', icon: 'bag', color: '#EE97AE', targetAmount: 5000 });
    const entryId = await useGoalsStore
      .getState()
      .addEntry(id, {
        accountId: PRIMARY_ACCOUNT_ID,
        kind: 'deposit',
        amount: 3000,
        occurredAt: at(1),
      });
    expect(await deleteGoalEntryWithUndo(entryId)).toBe(true);
    expect(useSnackbarStore.getState().current?.actionLabel).toBeTruthy();
    useSnackbarStore.getState().action();
    await new Promise((r) => setTimeout(r, 20));
    expect(
      useGoalsStore.getState().entries.find((e) => e.id === entryId)?.deletedAt,
    ).toBeUndefined();
    const bought = await markGoalBoughtWithUndo(id, {
      accountId: PRIMARY_ACCOUNT_ID,
      price: 4000,
      createExpense: true,
      category: 'Shopping',
      occurredAt: at(2),
    });
    expect(bought?.expenseId).toBeDefined();
    expect(useExpensesStore.getState().expenses).toHaveLength(1);
    useSnackbarStore.getState().action();
    await new Promise((r) => setTimeout(r, 50));
    expect(useExpensesStore.getState().expenses).toHaveLength(0);
    expect(useGoalsStore.getState().goals[0].status).toBe('active');
  });

  it('a goal in the bin can be restored', async () => {
    const g = await createGoal({ name: 'Bike', icon: 'car', color: '#E3B35E', targetAmount: 1 });
    await moveGoalToBin(g.id, T0);
    expect((await fetchAllGoals()).goals[0].deletedAt).toBe(T0);
    await restoreGoal(g.id);
    expect((await fetchAllGoals()).goals[0].deletedAt).toBeUndefined();
  });
});

describe('store account deletes', () => {
  it('binning an account shows undo and keeps one account', async () => {
    await hydrateFinance();
    const id = await useAccountsStore.getState().addAccount({ name: 'Savings', kind: 'savings' });
    expect(await deleteAccountWithUndo(id)).toBe(true);
    expect(
      useAccountsStore.getState().accounts.find((a) => a.id === id)?.deletedAt,
    ).toBeGreaterThan(0);
    useSnackbarStore.getState().action();
    await new Promise((r) => setTimeout(r, 20));
    expect(
      useAccountsStore.getState().accounts.find((a) => a.id === id)?.deletedAt,
    ).toBeUndefined();
    expect(await deleteAccountWithUndo(PRIMARY_ACCOUNT_ID)).toBe(true);
    useSnackbarStore.getState().hide();
    expect(await deleteAccountWithUndo(id)).toBe(false);
  });
});

describe('backup prepare round trip', () => {
  it('replaces finance tables in place, keeping ids', async () => {
    await ensureDefaultAccount(T0);
    const bank = await createAccount({ name: 'Bank', kind: 'bank' });
    await createTransfer({
      fromAccountId: PRIMARY_ACCOUNT_ID,
      toAccountId: bank.id,
      amount: 9,
      occurredAt: at(1),
    });
    await createIncome({ accountId: bank.id, amount: 77, category: 'Salary', occurredAt: at(1) });
    const g = await createGoal({ name: 'G', icon: 'gift', color: '#EE97AE', targetAmount: 10 });
    await addGoalEntry(g.id, { accountId: bank.id, kind: 'deposit', amount: 5, occurredAt: at(1) });
    const snapshot = {
      accounts: await fetchAllAccountsRaw(),
      transfers: await fetchAllTransfersRaw(),
      incomes: await fetchAllIncomesRaw(),
      goals: await fetchAllGoalsRaw(),
    };

    await database.write(() => database.unsafeResetDatabase());
    await ensureDefaultAccount(T0 + 1);
    await createAccount({ name: 'Junk', kind: 'other' });
    await database.write(async () => {
      await database.batch([
        ...(await prepareReplaceAllAccounts(snapshot.accounts, snapshot.transfers)),
        ...(await prepareReplaceAllIncomes(snapshot.incomes)),
        ...(await prepareReplaceAllGoals(snapshot.goals.goals, snapshot.goals.goalEntries)),
        ...(await prepareReplaceExpenseLinks([])),
      ]);
    });
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    expect((await fetchAllAccountsRaw()).sort(byId)).toEqual([...snapshot.accounts].sort(byId));
    expect(await fetchAllTransfersRaw()).toEqual(snapshot.transfers);
    expect(await fetchAllIncomesRaw()).toEqual(snapshot.incomes);
    expect(await fetchAllGoalsRaw()).toEqual(snapshot.goals);
  });
});
