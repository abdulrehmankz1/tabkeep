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
import { createExpense } from '../db/repositories/expenses';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { totalAvailable } from '../store/financeSelectors';
import { hydrateFinance } from '../store/financeHydration';
import { useExpensesStore } from '../store/useExpensesStore';
import {
  archiveAccountWithUndo,
  deleteAccountWithUndo,
  getDefaultAccountId,
  useAccountsStore,
} from '../store/useAccountsStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const flush = () => new Promise((r) => setTimeout(r, 20));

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

describe('undo restores the default account', () => {
  it('after binning the default', async () => {
    await hydrateFinance();
    await useAccountsStore.getState().addAccount({ name: 'Bank', kind: 'bank' });
    expect(getDefaultAccountId()).toBe(PRIMARY_ACCOUNT_ID);
    expect(await deleteAccountWithUndo(PRIMARY_ACCOUNT_ID)).toBe(true);
    expect(getDefaultAccountId()).not.toBe(PRIMARY_ACCOUNT_ID);
    useSnackbarStore.getState().action();
    await flush();
    expect(getDefaultAccountId()).toBe(PRIMARY_ACCOUNT_ID);
  });

  it('after archiving the default', async () => {
    await hydrateFinance();
    await useAccountsStore.getState().addAccount({ name: 'Bank', kind: 'bank' });
    expect(await archiveAccountWithUndo(PRIMARY_ACCOUNT_ID)).toBe(true);
    expect(getDefaultAccountId()).not.toBe(PRIMARY_ACCOUNT_ID);
    useSnackbarStore.getState().action();
    await flush();
    expect(getDefaultAccountId()).toBe(PRIMARY_ACCOUNT_ID);
  });
});

describe('unlinked expenses follow whatever account is the default', () => {
  it('an unlinked spend leaves Available when the default changes; a linked one stays', async () => {
    await hydrateFinance();
    const start = useAccountsStore.getState().accounts[0].balanceStartAt;
    const linked = await createExpense(
      {
        note: 'typed',
        category: 'Food',
        amount: -20000,
        occurredAt: new Date(start + 1000),
        source: 'manual',
      },
      new Date(start + 1000),
    );
    await useAccountsStore.getState().setExpenseAccount(linked.id, PRIMARY_ACCOUNT_ID);
    await createExpense(
      {
        note: 'scan',
        category: 'Food',
        amount: -50000,
        occurredAt: new Date(start + 1000),
        source: 'ocr',
      },
      new Date(start + 1000),
    );
    await useExpensesStore.getState().hydrate();
    const now = start + 2000;
    expect(totalAvailable(now)).toBe(-70000);
    const bank = await useAccountsStore
      .getState()
      .addAccount({ name: 'Bank', kind: 'bank', balanceStartAt: start + 1500 });
    await useAccountsStore.getState().setDefaultAccount(bank);
    expect(totalAvailable(now)).toBe(-20000);
  });
});

describe('hydrateFinance while another hydrate is in flight', () => {
  it('runs a fresh read for the later caller', async () => {
    let release!: () => void;
    const accountsHydrate = jest
      .fn<Promise<void>, []>()
      .mockImplementationOnce(() => new Promise<void>((r) => (release = r)))
      .mockResolvedValue(undefined);
    useAccountsStore.setState({ hydrate: accountsHydrate });
    useIncomeStore.setState({ hydrate: jest.fn(async () => {}) });
    useGoalsStore.setState({ hydrate: jest.fn(async () => {}) });
    const first = hydrateFinance();
    const second = hydrateFinance();
    release();
    await Promise.all([first, second]);
    expect(accountsHydrate).toHaveBeenCalledTimes(2);
  });
});
