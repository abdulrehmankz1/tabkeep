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
import { fetchAllPeopleRaw } from '../db/repositories/people';
import { createBackupPayload } from '../lib/backup';
import { calculateBalance } from '../lib/balance';
import { usePeopleStore } from '../store/usePeopleStore';

const store = () => usePeopleStore.getState();
const T = new Date('2026-03-10T10:30:00').getTime();

async function setup(entries: { amount: number; direction: 'gave' | 'received' }[] = [{ amount: 1000, direction: 'gave' }]) {
  const id = await store().addPerson('Ali');
  for (const e of entries) await store().addEntry(id, { ...e, occurredAt: new Date(T) });
  return id;
}
const person = (id: string) => store().people.find((p) => p.id === id)!;
const bal = (id: string) => calculateBalance(person(id).entries);

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await store().hydrate();
});

describe('updateEntry', () => {
  it('edits amount, direction, note and date and recalculates balance', async () => {
    const id = await setup([{ amount: 1000, direction: 'gave' }, { amount: 300, direction: 'received' }]);
    const target = person(id).entries.find((e) => e.amount === 1000)!;
    const newTime = new Date('2026-04-01T18:05:00').getTime();
    await store().updateEntry(id, target.id, { amount: 500, direction: 'received', note: '  rent  ', occurredAt: newTime });
    const e = person(id).entries.find((x) => x.id === target.id)!;
    expect(e).toMatchObject({ amount: 500, direction: 'received', note: 'rent', occurredAt: newTime, date: '2026-04-01' });
    expect(e.time).toBeTruthy();
    expect(bal(id)).toBe(-800);
  });

  it('clears note when blank', async () => {
    const id = await setup();
    const eid = person(id).entries[0].id;
    await store().updateEntry(id, eid, { amount: 1000, direction: 'gave', note: '   ', occurredAt: T });
    expect(person(id).entries[0].note).toBeUndefined();
  });

  it('rejects invalid patches and changes nothing', async () => {
    const id = await setup();
    const eid = person(id).entries[0].id;
    const ok = { amount: 1000, direction: 'gave' as const, occurredAt: T };
    const bad: any[] = [
      { ...ok, amount: 0 }, { ...ok, amount: -5 }, { ...ok, amount: NaN }, { ...ok, amount: 1.5 },
      { ...ok, amount: Infinity }, { ...ok, amount: Number.MAX_SAFE_INTEGER + 1 },
      { ...ok, direction: 'x' }, { ...ok, occurredAt: NaN }, { ...ok, occurredAt: Infinity },
    ];
    for (const patch of bad) await expect(store().updateEntry(id, eid, patch)).rejects.toThrow();
    await store().hydrate();
    expect(person(id).entries[0]).toMatchObject({ amount: 1000, direction: 'gave' });
  });

  it('rejects entry of another person, missing entry, missing or binned person', async () => {
    const a = await setup();
    const b = await setup();
    const ea = person(a).entries[0].id;
    const patch = { amount: 5, direction: 'gave' as const, occurredAt: T };
    await expect(store().updateEntry(b, ea, patch)).rejects.toThrow();
    await expect(store().updateEntry(a, 'nope', patch)).rejects.toThrow();
    await expect(store().updateEntry('nope', ea, patch)).rejects.toThrow();
    await store().moveToBin(a);
    await expect(store().updateEntry(a, ea, patch)).rejects.toThrow();
    await expect(store().deleteEntry(a, ea)).rejects.toThrow();
    await expect(store().deleteEntry(b, ea)).rejects.toThrow();
    expect(person(a).entries[0].amount).toBe(1000);
  });

  it('handles 1 paisa and very large amounts', async () => {
    const id = await setup();
    const eid = person(id).entries[0].id;
    await store().updateEntry(id, eid, { amount: 1, direction: 'gave', occurredAt: T });
    expect(bal(id)).toBe(1);
    await store().updateEntry(id, eid, { amount: 999999999999, direction: 'received', occurredAt: T });
    await store().hydrate();
    expect(bal(id)).toBe(-999999999999);
  });
});

describe('deleteEntry', () => {
  it('removes entry and balance, stays gone after re-hydrate, uses soft delete', async () => {
    const id = await setup([{ amount: 700, direction: 'gave' }, { amount: 200, direction: 'received' }]);
    const target = person(id).entries.find((e) => e.amount === 700)!;
    await store().deleteEntry(id, target.id);
    expect(person(id).entries).toHaveLength(1);
    expect(bal(id)).toBe(-200);
    await store().hydrate();
    expect(person(id).entries.map((e) => e.id)).not.toContain(target.id);
    const found = await database.get('transactions').query().fetch();
    expect(found).toHaveLength(1);
  });

  it('edit then delete works and backup excludes it', async () => {
    const id = await setup([{ amount: 100, direction: 'gave' }, { amount: 50, direction: 'gave' }]);
    const e = person(id).entries.find((x) => x.amount === 100)!;
    await store().updateEntry(id, e.id, { amount: 123, direction: 'gave', note: 'x', occurredAt: T });
    await store().deleteEntry(id, e.id);
    expect(bal(id)).toBe(50);
    const raw = await fetchAllPeopleRaw();
    expect(raw[0].entries.map((x) => x.amount)).toEqual([50]);
    const payload = await createBackupPayload();
    expect(JSON.stringify(payload)).not.toContain('"amount":123');
    await expect(store().deleteEntry(id, e.id)).rejects.toThrow();
  });

  it('permanently deleting a person still works after entry deletes', async () => {
    const id = await setup([{ amount: 100, direction: 'gave' }, { amount: 50, direction: 'gave' }]);
    await store().deleteEntry(id, person(id).entries[0].id);
    await store().permanentlyDelete(id);
    expect(store().people).toHaveLength(0);
    await store().hydrate();
    expect(store().people).toHaveLength(0);
  });
});
