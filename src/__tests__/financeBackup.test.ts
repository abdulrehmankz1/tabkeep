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

let mockPicked: { canceled: boolean; result?: { text: () => Promise<string> } } = {
  canceled: true,
};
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
  setExpenseAccount,
} from '../db/repositories/accounts';
import { createExpense, fetchAllExpenses } from '../db/repositories/expenses';
import { addGoalEntry, createGoal } from '../db/repositories/goals';
import { createIncome } from '../db/repositories/incomes';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { createBackupPayload, importBackup } from '../lib/backup';
import { BACKUP_VERSION, isValidBackupPayload } from '../lib/backupPayload';
import { balanceByAccount, netWorth, totalAvailable } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeCategoriesStore } from '../store/useIncomeCategoriesStore';
import { useIncomeStore } from '../store/useIncomeStore';

const T0 = new Date(2026, 5, 1, 9).getTime();
const at = (days: number) => new Date(T0 + days * 86400000);
const NOW = T0 + 9e9;
const pick = (text: string) => {
  mockPicked = { canceled: false, result: { text: async () => text } };
};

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

async function seed() {
  await ensureDefaultAccount(T0);
  const bank = await createAccount({
    name: 'Bank',
    kind: 'bank',
    openingBalance: 100000,
    balanceStartAt: T0,
  });
  const e = await createExpense(
    { note: 'fuel', category: 'Transport', amount: -2000, occurredAt: at(1), source: 'manual' },
    at(1),
  );
  await createExpense(
    { note: 'tea', category: 'Food', amount: -300, occurredAt: at(1), source: 'manual' },
    at(1),
  );
  await setExpenseAccount(e.id, bank.id, T0 + 10);
  await createIncome({
    accountId: PRIMARY_ACCOUNT_ID,
    amount: 50000,
    category: 'Salary',
    occurredAt: at(2),
  });
  await createTransfer({
    fromAccountId: bank.id,
    toAccountId: PRIMARY_ACCOUNT_ID,
    amount: 1000,
    occurredAt: at(3),
  });
  const g = await createGoal({ name: 'Bike', icon: 'car', color: '#E3B35E', targetAmount: 90000 });
  await addGoalEntry(g.id, {
    accountId: PRIMARY_ACCOUNT_ID,
    kind: 'deposit',
    amount: 7000,
    occurredAt: at(4),
  });
  useIncomeCategoriesStore
    .getState()
    .replaceAll([{ id: 'c1', name: 'Freelance', icon: 'briefcase', color: '#8FB3E0' }]);
  await useExpensesStore.getState().hydrate();
  await useAccountsStore.getState().hydrate();
  await useIncomeStore.getState().hydrate();
  await useGoalsStore.getState().hydrate();
  return bank;
}

const figures = (bankId: string) => ({
  primary: balanceByAccount(PRIMARY_ACCOUNT_ID, NOW),
  bank: balanceByAccount(bankId, NOW),
  available: totalAvailable(NOW),
  netWorth: netWorth(NOW),
});

describe('finance backup', () => {
  it('round-trips accounts, income, goals, transfers and expense links', async () => {
    const bank = await seed();
    const before = figures(bank.id);
    expect(before).toEqual({
      primary: 50000 - 300 + 1000 - 7000,
      bank: 100000 - 2000 - 1000,
      available: 140700,
      netWorth: 147700,
    });
    const backup = await createBackupPayload();
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.accounts).toHaveLength(2);
    expect(backup.expenses.find((x) => x.note === 'fuel')).toMatchObject({
      accountId: bank.id,
      accountLinkedAt: T0 + 10,
    });
    expect(backup.expenses.find((x) => x.note === 'tea')).not.toHaveProperty('accountId');
    expect(isValidBackupPayload(JSON.parse(JSON.stringify(backup)))).toBe(true);

    await database.write(() => database.unsafeResetDatabase());
    useIncomeCategoriesStore.getState().replaceAll([]);
    await ensureDefaultAccount(T0 + 99);
    pick(JSON.stringify(backup));
    expect(await importBackup()).toBe('restored');

    expect(figures(bank.id)).toEqual(before);
    expect(useIncomeCategoriesStore.getState().customs.map((c) => c.name)).toEqual(['Freelance']);
    const links = await fetchAllExpenseLinks();
    const fuel = (await fetchAllExpenses()).find((x) => x.note === 'fuel')!;
    expect(links).toEqual([{ expenseId: fuel.id, accountId: bank.id, createdAt: T0 + 10 }]);
    const again = await createBackupPayload();
    expect(again.accounts).toEqual(backup.accounts);
    expect(again.incomes).toEqual(backup.incomes);
    expect(again.goalEntries).toEqual(backup.goalEntries);
  });

  it('restores an old backup without the new tables and keeps a usable default account', async () => {
    const old = {
      version: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      expenses: [
        {
          amount: -500,
          category: 'Food',
          occurredAt: '2025-12-01T10:00:00.000Z',
          source: 'manual',
          createdAt: '2025-12-01T10:00:00.000Z',
        },
      ],
      people: [],
      settings: { currencyCode: 'PKR', themePreference: 'dark' },
    };
    expect(isValidBackupPayload(old)).toBe(true);
    pick(JSON.stringify(old));
    expect(await importBackup()).toBe('restored');
    const accounts = useAccountsStore.getState().accounts;
    expect(accounts.map((a) => a.id)).toEqual([PRIMARY_ACCOUNT_ID]);
    expect(useExpensesStore.getState().expenses).toHaveLength(1);
    expect(totalAvailable(NOW)).toBe(0);
  });

  it('keeps existing finance data when an old backup is restored', async () => {
    const bank = await seed();
    const old = {
      version: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      expenses: [],
      people: [],
      settings: { currencyCode: 'PKR', themePreference: 'dark' },
    };
    pick(JSON.stringify(old));
    expect(await importBackup()).toBe('restored');
    expect(
      useAccountsStore
        .getState()
        .accounts.map((a) => a.id)
        .sort(),
    ).toEqual([PRIMARY_ACCOUNT_ID, bank.id].sort());
    expect(useIncomeStore.getState().incomes).toHaveLength(1);
    expect(useAccountsStore.getState().links.size).toBe(0);
  });

  it('rejects malformed finance sections', () => {
    const base = {
      version: 3,
      createdAt: 'x',
      expenses: [],
      people: [],
      settings: { currencyCode: 'PKR', themePreference: 'dark' },
    };
    expect(isValidBackupPayload({ ...base, accounts: [{ id: 'a' }] })).toBe(false);
    expect(
      isValidBackupPayload({
        ...base,
        incomes: [
          { id: 'i', accountId: 'a', amount: 0, category: 'x', occurredAt: 1, createdAt: 1 },
        ],
      }),
    ).toBe(false);
    expect(
      isValidBackupPayload({
        ...base,
        goalEntries: [
          {
            id: 'e',
            goalId: 'g',
            accountId: 'a',
            kind: 'steal',
            amount: 1,
            occurredAt: 1,
            createdAt: 1,
          },
        ],
      }),
    ).toBe(false);
    expect(isValidBackupPayload({ ...base, version: 4 })).toBe(false);
    expect(isValidBackupPayload({ ...base, incomes: [] })).toBe(true);
  });
});
