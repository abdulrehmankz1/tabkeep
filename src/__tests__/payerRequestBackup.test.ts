jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});
let mockPicked = '';
jest.mock('expo-file-system', () => ({
  File: class {
    static pickFileAsync: () => Promise<unknown> = async () => ({ canceled: false, result: { text: async () => mockPicked } });
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import { incomingEntryId } from '../db/repositories/people';
import { createBackupPayload, importBackup } from '../lib/backup';
import { payerPersonId, personPayerRef } from '../lib/expensePayer';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';

const REQUEST = '11111111-2222-4333-8444-555555555555';
const people = () => usePeopleStore.getState();
const expenses = () => useExpensesStore.getState();
const figures = { amount: 70_000, direction: 'gave' as const, note: 'Loan', occurredAt: 1_700_000_000_000 };

async function personWithBothEntries() {
  const areesh = await people().addPerson('Areesh');
  await people().acceptIncomingEntry(areesh, REQUEST, figures);
  const expenseId = await expenses().addExpense({
    amount: 50_000,
    category: 'food',
    note: 'Lunch',
    occurredAt: new Date(1_700_000_100_000),
    source: 'manual',
  });
  await useAccountsStore.getState().setExpenseAccount(expenseId!, personPayerRef(areesh));
  await people().hydrate();
  return { areesh, expenseId: expenseId! };
}

const entriesOf = (name: string) => people().people.find((p) => p.name === name)!.entries;

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await Promise.all([people().hydrate(), expenses().hydrate(), useAccountsStore.getState().hydrate()]);
});

describe('a person with an accepted request and an expense they paid', () => {
  it('keeps both through two backups and restores', async () => {
    await personWithBothEntries();
    for (let round = 0; round < 2; round++) {
      mockPicked = JSON.stringify(await createBackupPayload());
      await importBackup();
    }
    const [expense] = expenses().expenses;
    const entries = entriesOf('Areesh');
    expect(entries).toHaveLength(2);
    expect(entries.find((e) => e.id === incomingEntryId(REQUEST))).toMatchObject({
      amount: 70_000,
      direction: 'gave',
    });
    expect(entries.find((e) => e.id === expense.id)).toMatchObject({
      amount: 50_000,
      direction: 'received',
    });
    const link = useAccountsStore.getState().links.get(expense.id);
    expect(payerPersonId(link?.accountId)).toBe(people().people[0].id);
  });

  it('still updates the restored debt with its expense and leaves the request entry alone', async () => {
    await personWithBothEntries();
    mockPicked = JSON.stringify(await createBackupPayload());
    await importBackup();
    const [expense] = expenses().expenses;
    await expenses().moveToBin(expense.id);
    await people().hydrate();
    expect(entriesOf('Areesh').map((e) => e.id)).toEqual([incomingEntryId(REQUEST)]);
    expect(await people().acceptIncomingEntry(people().people[0].id, REQUEST, figures)).toBe('alreadyAdded');
  });

  it('leaves everything as it was when the restore fails', async () => {
    await personWithBothEntries();
    mockPicked = JSON.stringify(await createBackupPayload());
    const before = entriesOf('Areesh');
    const batch = jest.spyOn(database.adapter, 'batch').mockRejectedValueOnce(new Error('disk full'));
    await expect(importBackup()).rejects.toThrow('disk full');
    batch.mockRestore();
    await people().hydrate();
    expect(entriesOf('Areesh')).toEqual(before);
    await people().updateEntry(people().people[0].id, incomingEntryId(REQUEST), { ...figures, amount: 1 });
    expect(entriesOf('Areesh').find((e) => e.id === incomingEntryId(REQUEST))?.amount).toBe(1);
  });
});
