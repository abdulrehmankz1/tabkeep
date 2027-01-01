import AsyncStorage from '@react-native-async-storage/async-storage';

import { database } from '../db/index';
import Expense from '../db/models/Expense';
import Person from '../db/models/Person';
import { fetchAllExpenseLinks } from '../db/repositories/accounts';
import * as peopleRepo from '../db/repositories/people';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { createBackupPayload, importBackup } from '../lib/backup';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { personPayerRef } from '../lib/expensePayer';
import { loadTombstones, recordTombstone } from '../lib/sync/tombstones';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount, netWorth } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { usePeopleStore } from '../store/usePeopleStore';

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

let mockText = '';
jest.mock('expo-file-system', () => ({
  File: class {
    static async pickFileAsync(): Promise<unknown> {
      return { canceled: false, result: { text: async () => mockText } };
    }
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

const WHEN = new Date(2026, 5, 1, 9);
const expenses = () => useExpensesStore.getState();
const accounts = () => useAccountsStore.getState();
const people = () => usePeopleStore.getState();
const entriesOf = (personId: string) => people().people.find((p) => p.id === personId)!.entries;
const dbEntries = () => database.get('transactions').query().fetch();

async function spend(amount = -50000, note = 'Food') {
  return expenses().addExpense({ note, category: 'Food', amount, occurredAt: WHEN, source: 'manual' });
}
async function paidBy(personId: string) {
  const id = await spend();
  await accounts().setExpenseAccount(id, personPayerRef(personId));
  return id;
}

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  usePeopleStore.setState({ people: [], hydrated: false });
  useExpensesStore.setState({ expenses: [], hydrated: false });
  await hydrateFinance();
});
afterEach(() => jest.restoreAllMocks());

describe('expense paid by a person', () => {
  it('records what is owed without touching an account', async () => {
    const areesh = await people().addPerson('Areesh');
    const before = balanceByAccount(PRIMARY_ACCOUNT_ID);
    const id = await paidBy(areesh);
    expect(entriesOf(areesh)).toEqual([
      expect.objectContaining({
        id,
        amount: 50000,
        direction: 'received',
        note: 'Food',
        occurredAt: +WHEN,
      }),
    ]);
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID)).toBe(before);
  });

  it('follows edits and payer switches', async () => {
    const a = await people().addPerson('A');
    const b = await people().addPerson('B');
    const id = await paidBy(a);
    const occurredAt = new Date(2026, 5, 3, 8);
    await expenses().updateExpense(id, { note: 'Tea', category: 'Food', amount: -700, occurredAt });
    expect(entriesOf(a)).toEqual([
      expect.objectContaining({ id, amount: 700, note: 'Tea', occurredAt: +occurredAt }),
    ]);
    await accounts().setExpenseAccount(id, personPayerRef(b));
    expect(entriesOf(a)).toEqual([]);
    expect(entriesOf(b)).toHaveLength(1);
    await accounts().setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    expect(entriesOf(b)).toEqual([]);
    await accounts().setExpenseAccount(id, personPayerRef(a));
    expect(entriesOf(a)).toHaveLength(1);
    await accounts().clearExpenseAccount(id);
    expect(entriesOf(a)).toEqual([]);
  });

  it('follows bin, restore, permanent delete and purge', async () => {
    const a = await people().addPerson('A');
    const id = await paidBy(a);
    await expenses().moveToBin(id);
    expect(entriesOf(a)).toEqual([]);
    recordTombstone(database, 'transactions', id);
    await expenses().restoreExpense(id);
    expect(entriesOf(a)).toHaveLength(1);
    expect((await loadTombstones(database)).transactions).not.toContain(id);
    await expenses().permanentlyDelete(id);
    expect(entriesOf(a)).toEqual([]);

    const old = await paidBy(a);
    await expenses().moveToBin(old);
    await database.write(async () => {
      const record = await database.get<Expense>('expenses').find(old);
      await record.update((e) => {
        e.deletedAt = Date.now() - (BIN_RETENTION_DAYS + 1) * 86400000;
      });
    });
    await expenses().purgeExpiredBinItems();
    expect(expenses().expenses).toEqual([]);
    expect(await dbEntries()).toEqual([]);
  });

  it('recreates the entry when sync already removed the deleted row', async () => {
    const a = await people().addPerson('A');
    const id = await paidBy(a);
    await accounts().setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    await expenses().updateExpense(id, { note: 'x', category: 'Food', amount: -900, occurredAt: WHEN });
    await database.adapter.destroyDeletedRecords('transactions', [id]);
    await accounts().setExpenseAccount(id, personPayerRef(a));
    expect(entriesOf(a)).toEqual([expect.objectContaining({ id, amount: 900 })]);
  });

  it('rejects a binned or missing person but keeps the entry of a person binned later', async () => {
    const a = await people().addPerson('A');
    const id = await paidBy(a);
    await people().moveToBin(a);
    await expenses().updateExpense(id, { note: 'x', category: 'Food', amount: -900, occurredAt: WHEN });
    expect(entriesOf(a)).toEqual([expect.objectContaining({ amount: 900 })]);
    const other = await spend();
    await expect(accounts().setExpenseAccount(other, personPayerRef(a))).rejects.toThrow('bin');
    await expect(accounts().setExpenseAccount(other, personPayerRef('nope'))).rejects.toThrow();
    expect(accounts().links.has(other)).toBe(false);
  });

  it('adds nothing back once the person is permanently deleted', async () => {
    const a = await people().addPerson('A');
    const id = await paidBy(a);
    await people().permanentlyDelete(a);
    await expenses().moveToBin(id);
    await expenses().restoreExpense(id);
    expect(await dbEntries()).toEqual([]);
  });

  it('repaying the person creates no expense', async () => {
    const a = await people().addPerson('A');
    await paidBy(a);
    await people().addEntry(a, { amount: 50000, direction: 'gave', occurredAt: WHEN });
    await expenses().hydrate();
    expect(expenses().expenses).toHaveLength(1);
  });

  it('does not refetch people when no person is involved', async () => {
    const a = await people().addPerson('A');
    await paidBy(a);
    const fetch = jest.spyOn(peopleRepo, 'fetchAllPeople');
    const id = await spend();
    await accounts().setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    await expenses().updateExpense(id, { note: 'x', category: 'Food', amount: -1, occurredAt: WHEN });
    await expenses().moveToBin(id);
    await expenses().restoreExpense(id);
    await expenses().permanentlyDelete(id);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('undoing a bought goal leaves no orphan entry', async () => {
    const a = await people().addPerson('A');
    const goalId = await useGoalsStore
      .getState()
      .addGoal({ name: 'Bike', icon: 'car', color: '#fff', targetAmount: 900 });
    const { expenseId } = await useGoalsStore.getState().markBought(goalId, {
      accountId: PRIMARY_ACCOUNT_ID,
      price: 900,
      createExpense: true,
      category: 'Other',
      occurredAt: WHEN,
    });
    await accounts().setExpenseAccount(expenseId!, personPayerRef(a));
    expect(entriesOf(a)).toHaveLength(1);
    await useGoalsStore.getState().undoBought(goalId, expenseId);
    expect(entriesOf(a)).toEqual([]);
    expect(await dbEntries()).toEqual([]);
  });

  it('survives a backup round trip with new ids, including a binned expense', async () => {
    const a = await people().addPerson('A');
    await people().addPerson('B');
    await people().addEntry(a, { amount: 100, direction: 'gave', occurredAt: WHEN });
    const live = await paidBy(a);
    const binned = await paidBy(a);
    await expenses().moveToBin(binned);
    const before = balanceByAccount(PRIMARY_ACCOUNT_ID);
    mockText = JSON.stringify(await createBackupPayload());
    expect(mockText).not.toContain('person:');
    expect(await importBackup()).toBe('restored');

    const restoredA = people().people.find((p) => p.name === 'A')!;
    const liveNow = expenses().expenses.find((e) => !e.deletedAt)!;
    const binnedNow = expenses().expenses.find((e) => e.deletedAt)!;
    expect(liveNow.id).not.toBe(live);
    expect(restoredA.entries).toHaveLength(2);
    expect(restoredA.entries.filter((e) => e.id === liveNow.id)).toHaveLength(1);
    expect((await fetchAllExpenseLinks()).map((l) => [l.expenseId, l.accountId]).sort()).toEqual(
      [liveNow.id, binnedNow.id].map((id) => [id, personPayerRef(restoredA.id)]).sort(),
    );
    expect(balanceByAccount(PRIMARY_ACCOUNT_ID)).toBe(before);
    await expenses().restoreExpense(binnedNow.id);
    expect(entriesOf(restoredA.id)).toHaveLength(3);
  });

  it.each(['permanent delete', 'bin expiry purge'])(
    'keeps balances across a backup after the %s of the payer',
    async (removal) => {
      const a = await people().addPerson('A');
      const id = await paidBy(a);
      const occurredAt = new Date();
      await expenses().updateExpense(id, { note: 'x', category: 'Food', amount: -900, occurredAt });
      await people().moveToBin(a);
      if (removal === 'permanent delete') await people().permanentlyDelete(a);
      else {
        await database.write(async () => {
          const record = await database.get<Person>('people').find(a);
          await record.update((p) => {
            p.deletedAt = Date.now() - (BIN_RETENTION_DAYS + 1) * 86400000;
          });
        });
        await people().hydrate();
      }
      expect(people().people).toEqual([]);
      const before = balanceByAccount(PRIMARY_ACCOUNT_ID);
      for (let round = 0; round < 2; round++) {
        mockText = JSON.stringify(await createBackupPayload());
        expect(mockText).not.toContain('person:');
        expect(await importBackup()).toBe('restored');
        expect(balanceByAccount(PRIMARY_ACCOUNT_ID)).toBe(before);
        expect(await dbEntries()).toEqual([]);
      }
    },
  );

  it('keeps Cash and net worth when a repaid payer is deleted before a backup', async () => {
    await accounts().updateAccount(PRIMARY_ACCOUNT_ID, {
      openingBalance: 1000000,
      balanceStartAt: 0,
    });
    const a = await people().addPerson('Areesh');
    await paidBy(a);
    await people().addEntry(a, { amount: 50000, direction: 'gave', occurredAt: WHEN });
    await people().moveToBin(a);
    await people().permanentlyDelete(a);
    expect([balanceByAccount(PRIMARY_ACCOUNT_ID), netWorth()]).toEqual([1000000, 1000000]);
    mockText = JSON.stringify(await createBackupPayload());
    expect(await importBackup()).toBe('restored');
    expect([balanceByAccount(PRIMARY_ACCOUNT_ID), netWorth()]).toEqual([1000000, 1000000]);
    expect(expenses().expenses).toHaveLength(1);
    expect(people().people).toEqual([]);
  });
});
