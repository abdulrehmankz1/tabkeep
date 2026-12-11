jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: [m.Expense, m.Person, m.Transaction, m.LogSheetRecord] }) };
});
jest.mock('expo-file-system', () => ({ File: class {}, Paths: { cache: '' } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import { calculateBalance } from '../lib/balance';
import { usePeopleStore } from '../store/usePeopleStore';

const store = () => usePeopleStore.getState();
const person = (id: string) => store().people.find((p) => p.id === id)!;

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await store().hydrate();
});

describe('updatePerson', () => {
  it('updates name and phone and survives re-hydrate', async () => {
    const id = await store().addPerson('Ali', '0300');
    await store().updatePerson(id, { name: '  Ali Raza ', phone: ' 0311 ' });
    expect(person(id)).toMatchObject({ name: 'Ali Raza', phone: '0311' });
    await store().hydrate();
    expect(person(id)).toMatchObject({ name: 'Ali Raza', phone: '0311' });
  });

  it('clears phone when blank', async () => {
    const id = await store().addPerson('Ali', '0300');
    await store().updatePerson(id, { name: 'Ali', phone: '   ' });
    expect(person(id).phone).toBeUndefined();
    await store().updatePerson(id, { name: 'Ali', phone: '0300' });
    await store().updatePerson(id, { name: 'Ali' });
    expect(person(id).phone).toBeUndefined();
  });

  it('rejects empty or too long names and changes nothing', async () => {
    const id = await store().addPerson('Ali', '0300');
    for (const name of ['', '   ', 'x'.repeat(61)]) {
      await expect(store().updatePerson(id, { name, phone: '999' })).rejects.toThrow();
    }
    await store().hydrate();
    expect(person(id)).toMatchObject({ name: 'Ali', phone: '0300' });
  });

  it('rejects a binned person', async () => {
    const id = await store().addPerson('Ali');
    await store().moveToBin(id);
    await expect(store().updatePerson(id, { name: 'Bob' })).rejects.toThrow('bin');
    await store().hydrate();
    expect(person(id).name).toBe('Ali');
  });

  it('rejects an unknown id', async () => {
    await expect(store().updatePerson('nope', { name: 'Bob' })).rejects.toThrow();
    expect(store().people).toHaveLength(0);
  });

  it('leaves entries and balance untouched after rename', async () => {
    const id = await store().addPerson('Ali');
    await store().addEntry(id, { amount: 1000, direction: 'gave', occurredAt: new Date() });
    await store().addEntry(id, { amount: 400, direction: 'received', occurredAt: new Date() });
    const before = person(id).entries.map((e) => e.id).sort();
    await store().updatePerson(id, { name: 'Bob' });
    expect(person(id).entries.map((e) => e.id).sort()).toEqual(before);
    expect(calculateBalance(person(id).entries)).toBe(600);
  });
});
