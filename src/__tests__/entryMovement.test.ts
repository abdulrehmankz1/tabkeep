import AsyncStorage from '@react-native-async-storage/async-storage';

import { database } from '../db/index';
import * as accountsRepo from '../db/repositories/accounts';
import type { EntryPatch } from '../db/repositories/people';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { createBackupPayload, importBackup, isValidBackupPayload } from '../lib/backup';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { movementFromTransfer, movementSides } from '../lib/entryMovement';
import { DELETED_PERSON_ID, personPayerRef } from '../lib/expensePayer';
import { loadTombstones, recordTombstone } from '../lib/sync/tombstones';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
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
const CASH = PRIMARY_ACCOUNT_ID;
const accounts = () => useAccountsStore.getState();
const people = () => usePeopleStore.getState();
const balance = balanceByAccount;
const dbTransfers = () => database.get('transfers').query().fetch();
const entriesOf = (personId: string) =>
  people().people.find((p) => p.id === personId)?.entries ?? [];
const accountOf = (entryId: string) => {
  const row = accounts().transfers.find((t) => t.id === entryId);
  return row && movementFromTransfer(row)?.accountId;
};

let areesh: string;
let bank: string;

async function give(accountId?: string | null, amount = 50000) {
  const before = new Set(entriesOf(areesh).map((e) => e.id));
  await people().addEntry(areesh, {
    amount,
    direction: 'gave',
    note: 'loan',
    occurredAt: WHEN,
    accountId,
  });
  return entriesOf(areesh).find((e) => !before.has(e.id))!;
}

const edit = (id: string, patch: Partial<EntryPatch>) => {
  const { amount, direction, note, occurredAt } = entriesOf(areesh).find((e) => e.id === id)!;
  return people().updateEntry(areesh, id, {
    amount,
    direction,
    note,
    occurredAt: occurredAt!,
    ...patch,
  });
};

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  usePeopleStore.setState({ people: [], hydrated: false });
  useExpensesStore.setState({ expenses: [], hydrated: false });
  await hydrateFinance();
  areesh = await people().addPerson('Areesh');
  bank = await accounts().addAccount({ name: 'Bank', kind: 'bank' });
});
afterEach(() => jest.restoreAllMocks());

describe('movement references', () => {
  const person = personPayerRef('p');
  it('reads the account and person of a movement', () => {
    for (const direction of ['gave', 'received'] as const)
      expect(movementFromTransfer({ id: 'e', ...movementSides(direction, 'cash', 'p') })).toEqual({
        entryId: 'e',
        accountId: 'cash',
        personId: 'p',
      });
  });
  it.each([
    ['cash', 'bank'],
    [person, person],
  ])('ignores %s to %s', (fromAccountId, toAccountId) => {
    expect(movementFromTransfer({ id: 'e', fromAccountId, toAccountId })).toBeUndefined();
  });
});

describe('account of an entry', () => {
  it('lowers the account when giving and raises it when receiving', async () => {
    const { id } = await give(CASH);
    await people().addEntry(areesh, {
      amount: 20000,
      direction: 'received',
      occurredAt: WHEN,
      accountId: bank,
    });
    expect([balance(CASH), balance(bank)]).toEqual([-50000, 20000]);
    expect(accounts().transfers.find((t) => t.id === id)).toMatchObject({
      fromAccountId: CASH,
      toAccountId: personPayerRef(areesh),
      amount: 50000,
      note: 'loan',
      occurredAt: WHEN.getTime(),
    });
    expect(useExpensesStore.getState().expenses).toEqual([]);
  });

  it.each([undefined, null])('records nothing for %s', async (accountId) => {
    const { id } = await give(accountId);
    await edit(id, { amount: 900 });
    await edit(id, { accountId: null });
    expect(await dbTransfers()).toEqual([]);
    expect(balance(CASH)).toBe(0);
  });

  it('follows every edit of the entry', async () => {
    const { id } = await give(CASH);
    const occurredAt = WHEN.getTime() + 5000;
    await edit(id, { amount: 700, note: 'changed', occurredAt });
    expect(accounts().transfers[0]).toMatchObject({ amount: 700, note: 'changed', occurredAt });
    await edit(id, { direction: 'received' });
    expect(balance(CASH)).toBe(700);
    await edit(id, { accountId: bank });
    expect([balance(CASH), balance(bank)]).toEqual([0, 700]);
    await edit(id, { accountId: null });
    expect(accountOf(id)).toBeUndefined();
    expect(balance(bank)).toBe(0);
    await edit(id, { amount: 800, direction: 'gave' });
    expect(accountOf(id)).toBeUndefined();
    await edit(id, { accountId: CASH });
    expect([balance(CASH), balance(bank)]).toEqual([-800, 0]);
    expect(await dbTransfers()).toHaveLength(1);
  });

  it('forgets an old deletion when a purged movement is chosen again', async () => {
    const { id } = await give();
    recordTombstone(database, 'transfers', id);
    await edit(id, { accountId: CASH });
    expect((await loadTombstones(database)).transfers).toEqual([]);
  });

  it('records an account again while the deletion of an old movement is pending', async () => {
    const { id } = await give(CASH);
    await database.write(async () => {
      const [row] = await dbTransfers();
      await row.markAsDeleted();
    });
    await edit(id, { accountId: bank, amount: 700 });
    expect(accountOf(id)).toBe(bank);
    expect([balance(CASH), balance(bank)]).toEqual([0, -700]);
  });

  it('records no movement the server would refuse for an entry of zero', async () => {
    await give(CASH, 0);
    expect(entriesOf(areesh)).toHaveLength(1);
    expect(await dbTransfers()).toEqual([]);
  });

  it('saves neither side when the other fails', async () => {
    await expect(give('missing')).rejects.toThrow('Account not found.');
    expect(await database.get('transactions').query().fetchCount()).toBe(0);
    const { id } = await give(CASH);
    await expect(edit(id, { amount: 1, accountId: 'missing' })).rejects.toThrow();
    jest.spyOn(database.adapter, 'batch').mockRejectedValueOnce(new Error('disk full'));
    await expect(people().deleteEntry(areesh, id)).rejects.toThrow('disk full');
    expect(await database.get('transactions').query().fetchCount()).toBe(1);
    expect(await database.get('transfers').query().fetchCount()).toBe(1);
  });

  it('writes an entry and its movement in one batch', async () => {
    const batch = jest.spyOn(database.adapter, 'batch');
    const entry = await give(CASH);
    await edit(entry.id, { amount: 900 });
    await people().deleteEntry(areesh, entry.id);
    await people().restoreEntry(areesh, entry);
    expect(batch.mock.calls.map(([operations]) => operations.length)).toEqual([2, 2, 2, 2]);
  });

  it('removes the effect on delete and restores it on undo', async () => {
    const entry = await give(bank);
    await people().deleteEntry(areesh, entry.id);
    recordTombstone(database, 'transfers', entry.id);
    expect(balance(bank)).toBe(0);
    await people().restoreEntry(areesh, entry);
    await people().restoreEntry(areesh, entry);
    expect(balance(bank)).toBe(-50000);
    expect(accountOf(entry.id)).toBe(bank);
    expect(entriesOf(areesh)).toHaveLength(1);
    expect((await loadTombstones(database)).transfers).toEqual([]);
  });

  it('undoes an entry without an account after its account was cleared', async () => {
    const entry = await give(bank);
    await edit(entry.id, { accountId: null });
    await people().deleteEntry(areesh, entry.id);
    await people().restoreEntry(areesh, entry);
    expect(accountOf(entry.id)).toBeUndefined();
    expect(balance(bank)).toBe(0);
  });

  it.each(['archiveAccount', 'moveToBin'] as const)(
    'keeps an account retired by %s but does not offer it again',
    async (retire) => {
      const { id } = await give(bank);
      const other = await give(CASH);
      await accounts()[retire](bank);
      await expect(give(bank)).rejects.toThrow();
      await expect(edit(other.id, { accountId: bank })).rejects.toThrow();
      await edit(id, { amount: 900, accountId: bank });
      await edit(id, { direction: 'received' });
      expect(accountOf(id)).toBe(bank);
      expect(balance(bank)).toBe(900);
    },
  );

  it('keeps balances when the person is binned, purged or permanently deleted', async () => {
    const { id } = await give(CASH);
    await people().moveToBin(areesh);
    await hydrateFinance();
    expect(balance(CASH)).toBe(-50000);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + (BIN_RETENTION_DAYS + 1) * 86400000);
    await people().purgeExpiredBinItems();
    await hydrateFinance();
    expect(people().people).toEqual([]);
    expect(balance(CASH)).toBe(-50000);
    expect(accountOf(id)).toBe(CASH);
  });

  it('never attaches an account to the entry of an expense', async () => {
    const id = await useExpensesStore.getState().addExpense({
      note: 'Food',
      category: 'Food',
      amount: -900,
      occurredAt: WHEN,
      source: 'manual',
    });
    await accounts().setExpenseAccount(id, personPayerRef(areesh));
    await expect(edit(id, { accountId: CASH })).rejects.toThrow();
    expect(await dbTransfers()).toEqual([]);
  });

  it('cannot be changed as an ordinary transfer', async () => {
    const { id } = await give(CASH);
    const input = { fromAccountId: CASH, toAccountId: bank, amount: 1, occurredAt: WHEN };
    for (const change of [
      () => accountsRepo.updateTransfer(id, input),
      () => accountsRepo.moveTransferToBin(id),
      () => accountsRepo.restoreTransfer(id),
      () => accountsRepo.permanentlyDeleteTransfer(id),
    ])
      await expect(change()).rejects.toThrow('Transfer belongs to a person entry.');
    expect(accountOf(id)).toBe(CASH);
  });

  it('keeps a saved entry when refreshing the accounts fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(accountsRepo, 'fetchAllTransfers').mockRejectedValueOnce(new Error('busy'));
    await give(CASH);
    expect(entriesOf(areesh)).toHaveLength(1);
  });
});

describe('backup of entry accounts', () => {
  async function restore(change: (payload: any) => void = () => {}) {
    const payload = JSON.parse(JSON.stringify(await createBackupPayload()));
    change(payload);
    expect(isValidBackupPayload(payload)).toBe(true);
    mockText = JSON.stringify(payload);
    await importBackup();
    areesh = people().people.find((p) => p.name === 'Areesh')?.id ?? '';
    return payload;
  }
  const linked = () =>
    entriesOf(areesh)
      .map((e) => [e.amount, accountOf(e.id)])
      .sort((x, y) => Number(x[0]) - Number(y[0]));

  async function seed() {
    await give(CASH, 100);
    await give(bank, 200);
    await give(undefined, 300);
    const cleared = await give(bank, 400);
    await edit(cleared.id, { accountId: null });
    await accounts().addTransfer({
      fromAccountId: CASH,
      toAccountId: bank,
      amount: 7,
      occurredAt: WHEN,
    });
    const bilal = await people().addPerson('Bilal');
    await people().addEntry(bilal, {
      amount: 5000,
      direction: 'received',
      occurredAt: WHEN,
      accountId: bank,
    });
    return bilal;
  }

  it('keeps links and balances through repeated restores', async () => {
    const bilal = await seed();
    await people().permanentlyDelete(bilal);
    const before = [balance(CASH), balance(bank)];
    expect(before).toEqual([-107, 4807]);
    const links = linked();
    const payload = await restore();
    expect(payload.version).toBe(3);
    expect(JSON.stringify(payload)).not.toContain(personPayerRef(bilal));
    for (let round = 0; round < 2; round++) {
      expect([balance(CASH), balance(bank)]).toEqual(before);
      expect(linked()).toEqual(links);
      expect(accounts().transfers).toHaveLength(4);
      expect(accounts().transfers.map((t) => movementFromTransfer(t)?.personId)).toContain(
        DELETED_PERSON_ID,
      );
      await restore();
    }
  });

  it('keeps the movements of a person in the bin', async () => {
    const bilal = await seed();
    await people().moveToBin(bilal);
    const before = balance(bank);
    await restore();
    expect(balance(bank)).toBe(before);
    const binned = people().people.find((p) => p.name === 'Bilal')!;
    await people().restorePerson(binned.id);
    expect(accountOf(binned.entries[0].id)).toBe(bank);
  });

  it('restores an entry of zero without a movement', async () => {
    await give(CASH, 100);
    await restore((payload) => (payload.people[0].entries[0].amount = 0));
    expect(entriesOf(areesh)).toHaveLength(1);
    expect(await dbTransfers()).toEqual([]);
  });

  it('restores a backup made before this feature without touching accounts', async () => {
    await seed();
    await restore((payload) => {
      for (const person of payload.people)
        for (const entry of person.entries) delete entry.accountId;
    });
    expect([balance(CASH), balance(bank)]).toEqual([-7, 7]);
  });

  it('ignores malformed accounts and stray movements', async () => {
    await seed();
    await restore((payload) => {
      const [areeshEntries] = payload.people
        .filter((p: any) => p.name === 'Areesh')
        .map((p: any) => p.entries);
      const broken = [5, {}, '', 'missing'];
      areeshEntries.forEach((e: any, i: number) => (e.accountId = broken[i]));
      const row = { ...payload.transfers[0], amount: 9 };
      payload.transfers.push(
        { ...row, id: 'x1', toAccountId: personPayerRef('someone') },
        { ...row, id: 'x2', fromAccountId: 'missing', toAccountId: personPayerRef('deleted') },
        { ...row, id: 'x3', fromAccountId: personPayerRef('deleted'), toAccountId: 'person:' },
      );
    });
    expect(linked().map(([, account]) => account)).toEqual(Array(4).fill(undefined));
    expect([balance(CASH), balance(bank)]).toEqual([-7, 5007]);
  });
});
