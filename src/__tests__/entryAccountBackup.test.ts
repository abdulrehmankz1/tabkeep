import { database } from '../db/index';
import { incomingEntryId } from '../db/repositories/people';
import { PRIMARY_ACCOUNT_ID as CASH } from '../lib/accountMeta';
import { createBackupPayload, importBackup, isValidBackupPayload } from '../lib/backup';
import { movementFromTransfer } from '../lib/entryMovement';
import { DELETED_PERSON_ID, payerPersonId, personPayerRef } from '../lib/expensePayer';
import { __setSyncClientForTests, startSync, stopSync, syncNow } from '../lib/sync/syncEngine';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount as balance } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { FakeServer } from '../testUtils/fakeSyncServer';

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
jest.mock('../lib/supabase', () => ({ isLocalAuth: false, supabase: {}, auth: {} }));
jest.mock('../lib/sync/connectivity', () => ({ isOnline: async () => true }));
let mockPicked = '';
jest.mock('expo-file-system', () => ({
  File: class {
    static async pickFileAsync(): Promise<unknown> {
      return { canceled: false, result: { text: async () => mockPicked } };
    }
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

jest.setTimeout(30000);

const REQUEST = '11111111-2222-4333-8444-555555555555';
const ACCEPTED = incomingEntryId(REQUEST);
const WHEN = new Date(2026, 5, 1, 9);
const people = () => usePeopleStore.getState();
const accounts = () => useAccountsStore.getState();
const person = () => people().people.find((p) => p.name === 'Areesh')!;
const accountOf = (id: string) => {
  const row = accounts().transfers.find((t) => t.id === id);
  return row && movementFromTransfer(row)?.accountId;
};

let server: FakeServer;
let bank: string;
let gaveId: string;

async function reload() {
  await Promise.all([people().hydrate(), useExpensesStore.getState().hydrate(), hydrateFinance()]);
}

async function settle() {
  for (let i = 0; i < 3; i++) await syncNow();
  await reload();
}

async function backUp(change: (payload: any) => void = () => {}) {
  const payload = JSON.parse(JSON.stringify(await createBackupPayload()));
  change(payload);
  expect(isValidBackupPayload(payload)).toBe(true);
  mockPicked = JSON.stringify(payload);
}

const withoutAccounts = (payload: any) => {
  for (const key of ['accounts', 'transfers', 'incomes', 'goals', 'goalEntries']) delete payload[key];
  for (const p of payload.people)
    for (const e of p.entries) {
      delete e.id;
      delete e.accountId;
    }
};

async function expectBackedUpFigures() {
  const [expense] = useExpensesStore.getState().expenses;
  const entries = person().entries.map((e) => [e.id, e.direction, e.amount]).sort();
  expect(entries).toEqual(
    [
      [ACCEPTED, 'received', 700],
      [expense.id, 'received', 900],
      [gaveId, 'gave', 50_000],
    ].sort(),
  );
  expect(payerPersonId(accounts().links.get(expense.id)?.accountId)).toBe(person().id);
  expect(accountOf(gaveId)).toBe(CASH);
  expect([balance(CASH), balance(bank)]).toEqual([-50_000, 0]);
  expect(accounts().transfers).toEqual([
    expect.objectContaining({ id: gaveId, toAccountId: personPayerRef(person().id) }),
  ]);
  const rows = await database.get('transfers').query().fetchIds();
  expect(new Set(rows).size).toBe(rows.length);
}

async function expectServerAgrees() {
  expect(server.live('transfers')).toEqual([
    expect.objectContaining({
      id: gaveId,
      from_account_id: CASH,
      to_account_id: personPayerRef(person().id),
      amount: 50_000,
    }),
  ]);
  expect(server.live('transactions').map((r) => r.id).sort()).toEqual(
    person().entries.map((e) => e.id).sort(),
  );
}

async function loadFreshDevice() {
  stopSync();
  await database.write(() => database.unsafeResetDatabase());
  startSync();
  await settle();
}

beforeEach(async () => {
  stopSync();
  await database.write(() => database.unsafeResetDatabase());
  server = new FakeServer(5000);
  __setSyncClientForTests(server as any);
  await reload();
  bank = await accounts().addAccount({ name: 'Bank', kind: 'bank' });
  const areesh = await people().addPerson('Areesh');
  await people().addEntry(areesh, {
    amount: 50_000,
    direction: 'gave',
    occurredAt: WHEN,
    accountId: CASH,
  });
  gaveId = person().entries[0].id;
  await people().acceptIncomingEntry(areesh, REQUEST, {
    amount: 700,
    direction: 'received',
    note: 'Food',
    occurredAt: WHEN.getTime(),
  });
  const expenseId = await useExpensesStore.getState().addExpense({
    amount: -900,
    category: 'Food',
    note: 'Lunch',
    occurredAt: WHEN,
    source: 'manual',
  });
  await accounts().setExpenseAccount(expenseId!, personPayerRef(areesh));
  startSync();
  await settle();
});
afterEach(() => {
  jest.restoreAllMocks();
  stopSync();
  __setSyncClientForTests(null);
});

describe('restoring a person with every kind of entry', () => {
  it('keeps everything through two restores and syncs', async () => {
    await expectBackedUpFigures();
    for (let round = 0; round < 2; round++) {
      await backUp();
      await importBackup();
      await expectBackedUpFigures();
    }
    await settle();
    await expectBackedUpFigures();
    await expectServerAgrees();
    await loadFreshDevice();
    await expectBackedUpFigures();
  });

  const CHANGES: Record<string, () => Promise<unknown>> = {
    'deleted and not pushed': () => people().deleteEntry(person().id, gaveId),
    'deleted and pushed': async () => {
      await people().deleteEntry(person().id, gaveId);
      await settle();
    },
    'moved to another account': () =>
      people().updateEntry(person().id, gaveId, {
        amount: 1,
        direction: 'received',
        occurredAt: WHEN.getTime(),
        accountId: bank,
      }),
    'cleared and pushed': async () => {
      await people().updateEntry(person().id, gaveId, {
        amount: 50_000,
        direction: 'gave',
        occurredAt: WHEN.getTime(),
        accountId: null,
      });
      await settle();
    },
    'left behind by a permanently deleted person': async () => {
      await people().permanentlyDelete(person().id);
      await settle();
    },
    'deleted on another device and not pulled': async () => {
      for (const table of ['transactions', 'transfers'])
        server.tables.get(table)!.get(gaveId)!._del = ++server.clock;
    },
    'changed on another device and not pulled': async () => {
      Object.assign(server.tables.get('transfers')!.get(gaveId)!, {
        from_account_id: bank,
        amount: 3,
        deleted_at: 5,
        _upd: ++server.clock,
      });
    },
  };

  it.each(Object.keys(CHANGES))('restores a movement that was %s, twice', async (change) => {
    await backUp();
    await CHANGES[change]();
    await importBackup();
    await expectBackedUpFigures();
    await importBackup();
    await expectBackedUpFigures();
    await settle();
    await expectBackedUpFigures();
    await expectServerAgrees();
  });

  it('removes the account of an entry that had none in the backup, for good', async () => {
    await backUp((payload) => {
      for (const e of payload.people[0].entries) delete e.accountId;
    });
    await people().deleteEntry(person().id, gaveId);
    await importBackup();
    await settle();
    expect(accountOf(gaveId)).toBeUndefined();
    expect(balance(CASH)).toBe(0);
    expect(server.live('transfers')).toEqual([]);
  });

  it('reuses the movement of a removed person when their request is accepted again', async () => {
    const figures = { amount: 700, direction: 'received' as const, occurredAt: WHEN.getTime() };
    await people().updateEntry(person().id, ACCEPTED, { ...figures, accountId: bank });
    await people().permanentlyDelete(person().id);
    const other = await people().addPerson('Bilal');
    await people().acceptIncomingEntry(other, REQUEST, figures);
    await settle();
    expect(balance(bank)).toBe(700);
    expect(accounts().transfers.find((t) => t.id === ACCEPTED)?.fromAccountId).toBe(
      personPayerRef(other),
    );
    await backUp();
    await importBackup();
    await settle();
    expect(balance(bank)).toBe(700);
  });

  it.each(['live', 'deleted'])('leaves a %s movement as it was when saving fails', async (state) => {
    await backUp();
    const entry = person().entries.find((e) => e.id === gaveId)!;
    if (state === 'deleted') await people().deleteEntry(person().id, gaveId);
    jest.spyOn(database.adapter, 'batch').mockRejectedValueOnce(new Error('disk full'));
    await expect(importBackup()).rejects.toThrow('disk full');
    await reload();
    if (state === 'deleted') {
      expect(accountOf(gaveId)).toBeUndefined();
      await people().restoreEntry(person().id, entry);
    }
    await expectBackedUpFigures();
    await accounts().updateAccount(bank, { name: 'Main bank' });
    await people().updateEntry(person().id, gaveId, {
      amount: 20,
      direction: 'gave',
      occurredAt: WHEN.getTime(),
    });
    expect(balance(CASH)).toBe(-20);
    await settle();
    expect(balance(CASH)).toBe(-20);
    expect(server.live('transfers')).toHaveLength(1);
  });

  it('ignores a stray movement that claims a restored entry', async () => {
    await backUp((payload) => {
      payload.transfers.push({
        id: ACCEPTED,
        fromAccountId: bank,
        toAccountId: personPayerRef(DELETED_PERSON_ID),
        amount: 9,
        occurredAt: 1,
        createdAt: 1,
      });
    });
    await importBackup();
    await expectBackedUpFigures();
  });
});

describe('restoring a backup made before accounts', () => {
  const choose = (accountId: string) => {
    const entry = person().entries.find((e) => e.amount === 50_000)!;
    return people().updateEntry(person().id, entry.id, {
      amount: entry.amount,
      direction: entry.direction,
      occurredAt: entry.occurredAt!,
      accountId,
    });
  };

  it('removes movements without an entry and counts a new choice once', async () => {
    const bilal = await people().addPerson('Bilal');
    await people().addEntry(bilal, {
      amount: 30,
      direction: 'gave',
      occurredAt: WHEN,
      accountId: bank,
    });
    await people().permanentlyDelete(bilal);
    await accounts().addTransfer({
      fromAccountId: CASH,
      toAccountId: bank,
      amount: 7,
      occurredAt: WHEN,
    });
    await settle();
    await backUp(withoutAccounts);
    await importBackup();
    expect([balance(CASH), balance(bank)]).toEqual([-7, 7]);
    expect(accounts().transfers).toHaveLength(1);
    await choose(CASH);
    expect([balance(CASH), balance(bank)]).toEqual([-50_007, 7]);
    await settle();
    expect([balance(CASH), balance(bank)]).toEqual([-50_007, 7]);
    expect(server.live('transfers')).toHaveLength(2);
  });

  it('keeps the account of an entry that is still there', async () => {
    await backUp((payload) => {
      const ids = payload.people[0].entries.map((e: any) => e.id);
      withoutAccounts(payload);
      payload.people[0].entries.forEach((e: any, i: number) => (e.id = ids[i]));
      payload.people[0].entries.find((e: any) => e.id === gaveId).amount = 40_000;
    });
    await importBackup();
    for (let round = 0; round < 2; round++) {
      expect(accountOf(gaveId)).toBe(CASH);
      expect(balance(CASH)).toBe(-40_000);
      expect(accounts().transfers[0].toAccountId).toBe(personPayerRef(person().id));
      await settle();
    }
    expect(server.live('transfers')).toMatchObject([{ id: gaveId, amount: 40_000 }]);
  });
});

describe('restoring while a sync is uploading', () => {
  it.each([
    ['push_changes', 'before'],
    ['push_changes', 'after'],
    ['push_finance_changes', 'before'],
    ['push_finance_changes', 'after'],
  ])('keeps every entry when it lands at %s, %s the server saves', async (name, moment) => {
    await people().updateEntry(person().id, gaveId, {
      amount: 60_000,
      direction: 'gave',
      occurredAt: WHEN.getTime(),
      accountId: CASH,
    });
    await people().updateEntry(person().id, gaveId, {
      amount: 50_000,
      direction: 'gave',
      occurredAt: WHEN.getTime(),
      accountId: CASH,
    });
    await backUp();
    const rpc = server.rpc.bind(server);
    let restored = 0;
    jest.spyOn(server, 'rpc').mockImplementation(async (called, args) => {
      if (called !== name || restored) return rpc(called, args);
      restored++;
      if (moment === 'before') await importBackup();
      const result = await rpc(called, args);
      if (moment === 'after') await importBackup();
      return result;
    });
    await syncNow();
    expect(restored).toBe(1);
    await settle();
    await expectBackedUpFigures();
    await expectServerAgrees();
    await loadFreshDevice();
    await expectBackedUpFigures();
  });
});

it('still receives edits from another phone when the sync after a restore was cut off', async () => {
  await backUp();
  await people().permanentlyDelete(person().id);
  await importBackup();
  const rpc = server.rpc.bind(server);
  let pushes = 0;
  const spy = jest.spyOn(server, 'rpc').mockImplementation(async (called, args) => {
    if (called === 'push_changes' && ++pushes === 2) throw new Error('Network request failed');
    return rpc(called, args);
  });
  await syncNow();
  expect(pushes).toBe(2);
  spy.mockRestore();
  for (const table of ['transactions', 'transfers'])
    Object.assign(server.tables.get(table)!.get(gaveId)!, {
      amount: 77_000,
      _upd: ++server.clock,
      _del: null,
    });
  server.clock += 10_000;
  await settle();
  expect(person().entries.find((e) => e.id === gaveId)?.amount).toBe(77_000);
  expect(balance(CASH)).toBe(-77_000);
  expect(server.live('transactions').find((r) => r.id === gaveId)?.amount).toBe(77_000);
});

it('undo does not bring back an account the entry no longer had', async () => {
  const request = '22222222-2222-4333-8444-555555555555';
  const id = incomingEntryId(request);
  const snapshot = { amount: 800, direction: 'gave' as const, note: 'Tea', occurredAt: WHEN.getTime() };
  const accept = () => people().acceptIncomingEntry(person().id, request, snapshot);
  const entry = () => person().entries.find((e) => e.id === id)!;
  await accept();
  await people().updateEntry(person().id, id, { ...snapshot, accountId: bank });
  expect(balance(bank)).toBe(-800);
  await people().deleteEntry(person().id, id);
  await accept();
  const copy = entry();
  await people().deleteEntry(person().id, id);
  await people().restoreEntry(person().id, copy);
  await reload();
  expect(entry()).toBeDefined();
  expect([balance(bank), accountOf(id)]).toEqual([0, undefined]);
  await settle();
  expect(balance(bank)).toBe(0);
});
