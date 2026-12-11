import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: [m.Expense, m.Person, m.Transaction, m.LogSheetRecord] }) };
});

let mockPicked: { canceled: boolean; result?: { text: () => Promise<string> } } = { canceled: true };
jest.mock('expo-file-system', () => ({
  File: class {
    static pickFileAsync: jest.Mock = jest.fn(async () => mockPicked);
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import schema from '../db/schema';
import {
  createExpense,
  fetchAllExpenses,
  fetchAllExpensesRaw,
  moveExpenseToBin,
  permanentlyDeleteExpense,
  purgeExpiredExpenses,
  restoreExpense,
  updateExpense,
} from '../db/repositories/expenses';
import {
  createEntry,
  createPerson,
  fetchAllPeople,
  movePersonToBin,
  permanentlyDeletePerson,
  purgeExpiredPeople,
  restorePerson,
} from '../db/repositories/people';
import { removeDemoData } from '../db/seed';
import { MOCK_EXPENSES } from '../data/mockExpenses';
import { MOCK_PEOPLE } from '../data/mockPeople';
import { BACKUP_VERSION, isValidBackupPayload } from '../lib/backupPayload';
import { createBackupPayload, importBackup } from '../lib/backup';
import { useCategoriesStore } from '../store/useCategoriesStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';

const DAY = 86400000;
const when = new Date(2026, 5, 1, 10, 30);

async function wipe() {
  await database.write(async () => {
    await database.unsafeResetDatabase();
  });
}

beforeEach(async () => {
  await wipe();
  await AsyncStorage.clear();
  useExpensesStore.setState({ expenses: [], hydrated: false });
  usePeopleStore.setState({ people: [], hydrated: false });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('schema', () => {
  it('stores money columns as number type', () => {
    for (const t of ['expenses', 'transactions']) {
      const col = (schema.tables as any)[t].columns.amount;
      expect(col.type).toBe('number');
    }
  });
});

describe('amount round trip', () => {
  const amounts = [150000, 200000, 10000000, 123456789012, 99, 1];
  it.each(amounts)('expense %d survives create, restart-hydrate and raw export', async (a) => {
    await createExpense({ note: 'n', category: 'Food', amount: -a, occurredAt: when, source: 'manual' });
    await useExpensesStore.getState().hydrate();
    const [e] = useExpensesStore.getState().expenses;
    expect(e.amount).toBe(-a);
    expect(Number.isInteger(e.amount)).toBe(true);
    expect((await fetchAllExpensesRaw())[0].amount).toBe(-a);
  });
  it.each(amounts)('udhaar entry %d survives', async (a) => {
    const p = await createPerson('Ali');
    await createEntry(p.id, { amount: a, direction: 'gave', occurredAt: when });
    await usePeopleStore.getState().hydrate();
    expect(usePeopleStore.getState().people[0].entries[0].amount).toBe(a);
  });
  it('rejects fractional, NaN and unsafe amounts instead of storing floats', async () => {
    const base = { note: 'n', category: 'Food', occurredAt: when, source: 'manual' as const };
    for (const amount of [1500.5, Number.NaN, Infinity, 2 ** 60]) {
      await expect(createExpense({ ...base, amount })).rejects.toThrow();
    }
    const e = await createExpense({ ...base, amount: -100 });
    await expect(updateExpense(e.id, { note: 'x', category: 'Food', amount: -10.25, occurredAt: when })).rejects.toThrow();
    const p = await createPerson('Z');
    await expect(createEntry(p.id, { amount: 0.1 + 0.2, direction: 'gave', occurredAt: when })).rejects.toThrow();
    await expect(createEntry(p.id, { amount: -5, direction: 'gave', occurredAt: when })).rejects.toThrow();
    expect((await fetchAllExpenses())[0].amount).toBe(-100);
  });
});

describe('hydrate after restart', () => {
  it('returns identical expenses, people and transactions', async () => {
    await createExpense({ note: 'a', category: 'Food', amount: -85000, occurredAt: when, source: 'manual' }, new Date(1000));
    await createExpense({ note: 'b', category: 'Rent', amount: -3500000, occurredAt: when, source: 'ocr', receiptImage: 'file:///r.jpg' }, new Date(2000));
    const p = await createPerson('Basit', '0300', new Date(3000));
    await createEntry(p.id, { amount: 200000, direction: 'gave', note: 'loan', occurredAt: when }, new Date(4000));
    await createEntry(p.id, { amount: 100000, direction: 'received', occurredAt: new Date(2026, 5, 2) }, new Date(5000));

    await useExpensesStore.getState().hydrate();
    await usePeopleStore.getState().hydrate();
    const e1 = useExpensesStore.getState().expenses;
    const p1 = usePeopleStore.getState().people;

    useExpensesStore.setState({ expenses: [], hydrated: false });
    usePeopleStore.setState({ people: [], hydrated: false });
    await useExpensesStore.getState().hydrate();
    await usePeopleStore.getState().hydrate();
    expect(useExpensesStore.getState().expenses).toEqual(e1);
    expect(usePeopleStore.getState().people).toEqual(p1);
    expect(p1[0].entries).toHaveLength(2);
    expect(e1).toHaveLength(2);
  });
});

describe('soft delete, restore, hard delete, purge', () => {
  it('expense lifecycle', async () => {
    const e = await createExpense({ note: 'x', category: 'Food', amount: -500, occurredAt: when, source: 'manual' });
    await moveExpenseToBin(e.id);
    expect((await fetchAllExpenses())[0].deletedAt).toEqual(expect.any(Number));
    await restoreExpense(e.id);
    expect((await fetchAllExpenses())[0].deletedAt).toBeUndefined();
    await moveExpenseToBin(e.id);
    await permanentlyDeleteExpense(e.id);
    expect(await fetchAllExpenses()).toHaveLength(0);
  });

  it('purge removes only items older than retention', async () => {
    const old = await createExpense({ note: 'old', category: 'Food', amount: -1, occurredAt: when, source: 'manual' });
    const fresh = await createExpense({ note: 'fresh', category: 'Food', amount: -2, occurredAt: when, source: 'manual' });
    const live = await createExpense({ note: 'live', category: 'Food', amount: -3, occurredAt: when, source: 'manual' });
    await moveExpenseToBin(fresh.id);
    const spy = jest.spyOn(Date, 'now').mockReturnValue(Date.now() - 61 * DAY);
    await moveExpenseToBin(old.id);
    spy.mockRestore();
    await purgeExpiredExpenses();
    const left = (await fetchAllExpenses()).map((x) => x.id).sort();
    expect(left).toEqual([fresh.id, live.id].sort());
  });

  it('person hard delete cascades to transactions, leaving no orphans', async () => {
    const a = await createPerson('A');
    const b = await createPerson('B');
    await createEntry(a.id, { amount: 100, direction: 'gave', occurredAt: when });
    await createEntry(b.id, { amount: 700, direction: 'gave', occurredAt: when });
    await permanentlyDeletePerson(a.id);
    const people = await fetchAllPeople();
    expect(people.map((p) => p.name)).toEqual(['B']);
    expect(await database.get('transactions').query().fetchCount()).toBe(1);
    expect(people[0].entries[0].amount).toBe(700);
  });

  it('person soft delete keeps entries; restore returns the same balance data', async () => {
    const a = await createPerson('A');
    await createEntry(a.id, { amount: 250000, direction: 'gave', occurredAt: when });
    await movePersonToBin(a.id);
    expect((await fetchAllPeople())[0].entries).toHaveLength(1);
    await restorePerson(a.id);
    const [p] = await fetchAllPeople();
    expect(p.deletedAt).toBeUndefined();
    expect(p.entries[0].amount).toBe(250000);
  });

  it('expired person purge removes their entries but not other people', async () => {
    const old = await createPerson('Old');
    const keep = await createPerson('Keep');
    await createEntry(old.id, { amount: 5, direction: 'gave', occurredAt: when });
    await createEntry(keep.id, { amount: 6, direction: 'gave', occurredAt: when });
    const spy = jest.spyOn(Date, 'now').mockReturnValue(Date.now() - 90 * DAY);
    await movePersonToBin(old.id);
    spy.mockRestore();
    await purgeExpiredPeople();
    const people = await fetchAllPeople();
    expect(people.map((p) => p.name)).toEqual(['Keep']);
    expect(await database.get('transactions').query().fetchCount()).toBe(1);
  });

  it('purge racing a restore never leaves orphan transactions', async () => {
    const p = await createPerson('Race');
    await createEntry(p.id, { amount: 5, direction: 'gave', occurredAt: when });
    const spy = jest.spyOn(Date, 'now').mockReturnValue(Date.now() - 90 * DAY);
    await movePersonToBin(p.id);
    spy.mockRestore();
    await Promise.allSettled([purgeExpiredPeople(), restorePerson(p.id)]);
    const people = await fetchAllPeople();
    if (people.length) expect(people[0].entries).toHaveLength(1);
    expect(await database.get('transactions').query().fetchCount()).toBe(people.length);
  });

  it('refuses to add an entry for a person that no longer exists', async () => {
    const p = await createPerson('Gone');
    await permanentlyDeletePerson(p.id);
    await expect(createEntry(p.id, { amount: 5, direction: 'gave', occurredAt: when })).rejects.toThrow();
    expect(await database.get('transactions').query().fetchCount()).toBe(0);
  });
});

describe('concurrent writes', () => {
  it('rapid parallel saves all persist with unique ids and no lost update', async () => {
    const inputs = Array.from({ length: 25 }, (_, i) => ({ note: `n${i}`, category: 'Food', amount: -(i + 1) * 100, occurredAt: when, source: 'manual' as const }));
    const created = await Promise.all(inputs.map((i) => useExpensesStore.getState().addExpense(i)));
    expect(new Set(created).size).toBe(25);
    expect(useExpensesStore.getState().expenses).toHaveLength(25);
    const db = await fetchAllExpenses();
    expect(db.reduce((s, e) => s + e.amount, 0)).toBe(-100 * (25 * 26) / 2);
  });
  it('parallel entries to one person all land and total correctly', async () => {
    const id = await usePeopleStore.getState().addPerson('P');
    await Promise.all(Array.from({ length: 20 }, () => usePeopleStore.getState().addEntry(id, { amount: 1000, direction: 'gave', occurredAt: when })));
    const p = usePeopleStore.getState().people.find((x) => x.id === id)!;
    expect(p.entries).toHaveLength(20);
    expect((await fetchAllPeople())[0].entries).toHaveLength(20);
  });
});

const settings = () => useSettingsStore.getState();

async function seedReal() {
  await createExpense({ note: 'Petrol', category: 'Transport', amount: -150000, occurredAt: when, source: 'manual' }, new Date(1));
  await createExpense({ note: 'Gift', category: 'My Cat', amount: -10000000, occurredAt: when, source: 'ocr', receiptImage: 'file:///r.jpg' }, new Date(2));
  const p = await createPerson('Basit', '0300', new Date(3));
  await createEntry(p.id, { amount: 200000, direction: 'gave', note: 'n', occurredAt: when }, new Date(4));
  const dead = await createPerson('Dead', undefined, new Date(5));
  await createEntry(dead.id, { amount: 1, direction: 'received', occurredAt: when }, new Date(6));
  await movePersonToBin(dead.id);
}

const canon = (raw: any) => JSON.parse(JSON.stringify(raw, (k, v) => (k === 'deletedAt' && typeof v === 'number' ? 'D' : v)));

describe('backup export / import', () => {
  const pick = (text: string) => {
    mockPicked = { canceled: false, result: { text: async () => text } };
  };

  it('export then replace-all restores identical udhaar, expenses and categories', async () => {
    useCategoriesStore.getState().replaceAll([{ id: 'c1', name: 'My Cat', icon: 'coffee', color: '#112233' }]);
    await seedReal();
    const backup = await createBackupPayload();
    const text = JSON.stringify(backup);

    await wipe();
    useCategoriesStore.getState().replaceAll([]);
    await createExpense({ note: 'junk', category: 'Food', amount: -1, occurredAt: when, source: 'manual' });

    pick(text);
    expect(await importBackup()).toBe('restored');
    const again = await createBackupPayload();
    expect(canon(again.expenses)).toEqual(canon(backup.expenses));
    expect(canon(again.people)).toEqual(canon(backup.people));
    expect(again.customCategories).toEqual(backup.customCategories);
    expect(again.customCategories).toHaveLength(1);
    expect(useExpensesStore.getState().expenses.map((e) => e.amount).sort((a, b) => a - b)).toEqual([-10000000, -150000]);
    expect(usePeopleStore.getState().people).toHaveLength(2);
  });

  it.each([
    ['not json', '{{{'],
    ['empty object', '{}'],
    ['array', '[]'],
    ['no version', JSON.stringify({ expenses: [], people: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } })],
    ['future version', JSON.stringify({ version: BACKUP_VERSION + 1, expenses: [], people: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } })],
    ['bad expense amount', JSON.stringify({ version: 2, expenses: [{ amount: 1.5, category: 'x', occurredAt: '2026-01-01', createdAt: '2026-01-01', source: 'manual' }], people: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } })],
    ['null people', JSON.stringify({ version: 2, expenses: [], people: null, settings: { currencyCode: 'PKR', themePreference: 'dark' } })],
  ])('rejects %s without touching existing data', async (_n, text) => {
    await seedReal();
    useSettingsStore.setState({ currencyCode: 'PKR' });
    const before = canon(await createBackupPayload());
    pick(text);
    await expect(importBackup()).rejects.toThrow();
    const after = canon(await createBackupPayload());
    expect(after.expenses).toEqual(before.expenses);
    expect(after.people).toEqual(before.people);
  });

  it('a failing batch rolls back: existing data stays and settings are not applied', async () => {
    await seedReal();
    useSettingsStore.setState({ currencyCode: 'PKR' });
    const before = canon(await createBackupPayload());
    const good = { version: 2, createdAt: '2026-01-01T00:00:00.000Z', expenses: [{ amount: -5, category: 'Food', occurredAt: '2026-01-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z', source: 'manual' }], people: [], settings: { currencyCode: 'USD', themePreference: 'light' } };
    pick(JSON.stringify(good));
    const spy = jest.spyOn(database, 'batch').mockRejectedValueOnce(new Error('disk full'));
    await expect(importBackup()).rejects.toThrow('disk full');
    spy.mockRestore();
    const after = canon(await createBackupPayload());
    expect(after.expenses).toEqual(before.expenses);
    expect(after.people).toEqual(before.people);
    expect(settings().currencyCode).toBe('PKR');
  });

  it('accepts a v1 backup (no logSheets) and keeps existing log data path untouched', () => {
    expect(isValidBackupPayload({ version: 1, expenses: [], people: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } })).toBe(true);
  });

  it('rejects non-string note / phone / receiptImage', () => {
    const s = { currencyCode: 'PKR', themePreference: 'dark' };
    const exp = { amount: -1, category: 'x', occurredAt: '2026-01-01', createdAt: '2026-01-01', source: 'manual' };
    expect(isValidBackupPayload({ version: 2, expenses: [{ ...exp, receiptImage: 5 }], people: [], settings: s })).toBe(false);
    expect(isValidBackupPayload({ version: 2, expenses: [], people: [{ name: 'a', phone: 3, createdAt: '2026-01-01', entries: [] }], settings: s })).toBe(false);
  });
});

describe('removeDemoData', () => {
  const addAllDemo = async () => {
    for (const m of MOCK_EXPENSES) {
      await createExpense({ note: m.note, category: m.category, amount: m.amount, occurredAt: when, source: 'manual' });
    }
    for (const m of MOCK_PEOPLE) {
      const p = await createPerson(m.name);
      for (const e of m.entries) await createEntry(p.id, { amount: e.amount, direction: e.direction, occurredAt: when });
    }
  };

  it('removes the complete seeded demo set once, keeping real data', async () => {
    await addAllDemo();
    await createExpense({ note: 'Real', category: 'Food', amount: -777, occurredAt: when, source: 'manual' });
    await removeDemoData();
    const left = await fetchAllExpenses();
    expect(left.map((e) => e.note)).toEqual(['Real']);
    expect(await fetchAllPeople()).toHaveLength(0);
  });

  it('never deletes a user row that merely resembles one demo row', async () => {
    await createExpense({ note: 'Petrol', category: 'Transport', amount: -150000, occurredAt: when, source: 'manual' });
    const p = await createPerson('Ali');
    await createEntry(p.id, { amount: 50000, direction: 'received', occurredAt: when });
    await removeDemoData();
    expect(await fetchAllExpenses()).toHaveLength(1);
    expect(await fetchAllPeople()).toHaveLength(1);
  });

  it('keeps a real duplicate of a demo row when the full set is removed', async () => {
    await addAllDemo();
    await createExpense({ note: 'Petrol', category: 'Transport', amount: -150000, occurredAt: when, source: 'manual' });
    await removeDemoData();
    expect(await fetchAllExpenses()).toHaveLength(1);
  });

  it('runs only once', async () => {
    await removeDemoData();
    await addAllDemo();
    await removeDemoData();
    expect(await fetchAllExpenses()).toHaveLength(MOCK_EXPENSES.length);
  });
});

describe('settings and categories persistence', () => {
  it('categories store drops corrupt persisted entries instead of crashing', async () => {
    await AsyncStorage.setItem('tabkeep-categories', JSON.stringify({ state: { customs: 'garbage' }, version: 0 }));
    await useCategoriesStore.persist.rehydrate();
    expect(useCategoriesStore.getState().customs.map((c) => c.name)).toEqual(['Food', 'Rent', 'Bills', 'Transport', 'Other']);
  });
  it('settings migrate from an old version keeps currency/theme and sets language', async () => {
    await AsyncStorage.setItem('tabkeep-settings', JSON.stringify({ state: { currencyCode: 'USD', themePreference: 'light' }, version: 0 }));
    await useSettingsStore.persist.rehydrate();
    const s = useSettingsStore.getState();
    expect([s.currencyCode, s.themePreference, s.language]).toEqual(['USD', 'light', 'en']);
  });
});
