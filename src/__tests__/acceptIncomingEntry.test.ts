jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});
jest.mock('expo-file-system', () => ({ File: class {}, Paths: { cache: '' } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import { incomingEntryId } from '../db/repositories/people';
import { calculateBalance } from '../lib/balance';
import { EntrySnapshot } from '../lib/entryRequest';
import { emptyTombstones, loadTombstones, saveTombstones } from '../lib/sync/tombstones';
import { usePeopleStore } from '../store/usePeopleStore';

const store = () => usePeopleStore.getState();
const person = (id: string) => store().people.find((p) => p.id === id)!;
const REQUEST = '11111111-2222-4333-8444-555555555555';
const mirrored: EntrySnapshot = { amount: 50000, direction: 'received', note: ' Food ', occurredAt: 1_700_000_000_000 };

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await store().hydrate();
});

describe('acceptIncomingEntry', () => {
  it('adds the entry under an id derived from the request', async () => {
    const id = await store().addPerson('Ahmed');
    expect(await store().acceptIncomingEntry(id, REQUEST, mirrored)).toBe('added');
    expect(person(id).entries).toHaveLength(1);
    expect(person(id).entries[0]).toMatchObject({
      id: incomingEntryId(REQUEST), amount: 50000, direction: 'received', note: 'Food', occurredAt: mirrored.occurredAt,
    });
    expect(calculateBalance(person(id).entries)).toBe(-50000);
  });

  it('never adds twice: double tap, reopen, or another person', async () => {
    const id = await store().addPerson('Ahmed');
    const other = await store().addPerson('Bilal');
    const results = await Promise.all([
      store().acceptIncomingEntry(id, REQUEST, mirrored),
      store().acceptIncomingEntry(id, REQUEST, mirrored),
    ]);
    expect(results.sort()).toEqual(['added', 'alreadyAdded']);
    expect(await store().acceptIncomingEntry(other, REQUEST, mirrored)).toBe('alreadyAdded');
    expect(person(id).entries).toHaveLength(1);
    expect(person(other).entries).toHaveLength(0);
  });

  it('keeps later edits by the recipient', async () => {
    const id = await store().addPerson('Ahmed');
    await store().acceptIncomingEntry(id, REQUEST, mirrored);
    await store().updateEntry(id, incomingEntryId(REQUEST), { ...mirrored, amount: 1 });
    expect(await store().acceptIncomingEntry(id, REQUEST, mirrored)).toBe('alreadyAdded');
    expect(person(id).entries[0].amount).toBe(1);
  });

  it('can add it back, once, after the recipient deleted it', async () => {
    const id = await store().addPerson('Ahmed');
    const other = await store().addPerson('Bilal');
    await store().acceptIncomingEntry(id, REQUEST, mirrored);
    await store().deleteEntry(id, incomingEntryId(REQUEST));
    expect(await store().acceptIncomingEntry(other, REQUEST, mirrored)).toBe('added');
    expect(await store().acceptIncomingEntry(other, REQUEST, mirrored)).toBe('alreadyAdded');
    expect(person(id).entries).toHaveLength(0);
    expect(person(other).entries).toHaveLength(1);
  });

  it('clears a waiting deletion so sync does not remove the entry again', async () => {
    const id = await store().addPerson('Ahmed');
    await saveTombstones(database, { ...emptyTombstones(), transactions: [incomingEntryId(REQUEST), 'other'] });
    await store().acceptIncomingEntry(id, REQUEST, mirrored);
    expect((await loadTombstones(database)).transactions).toEqual(['other']);
  });

  it('adds nothing for a binned or missing person or bad figures, and can be retried', async () => {
    const id = await store().addPerson('Ahmed');
    await store().moveToBin(id);
    await expect(store().acceptIncomingEntry(id, REQUEST, mirrored)).rejects.toThrow('bin');
    await expect(store().acceptIncomingEntry('nope', REQUEST, mirrored)).rejects.toThrow();
    await store().restorePerson(id);
    await expect(store().acceptIncomingEntry(id, REQUEST, { ...mirrored, amount: 0 })).rejects.toThrow('Amount');
    await expect(store().acceptIncomingEntry(id, '', mirrored)).rejects.toThrow('Request id');
    expect(await store().acceptIncomingEntry(id, REQUEST, mirrored)).toBe('added');
  });
});
