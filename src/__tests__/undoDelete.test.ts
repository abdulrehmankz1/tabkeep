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
jest.mock('../lib/logSheetPhotos', () => ({
  photoExists: () => true,
  isPersistedPhoto: () => true,
  persistLogSheetPhoto: (_id: string, uri: string) => uri,
  deleteLogSheetPhoto: jest.fn(),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));

import { database } from '../db/index';
import Transaction from '../db/models/Transaction';
import { loadTombstones, recordTombstone } from '../lib/sync/tombstones';
import { calculateBalance } from '../lib/balance';
import { confirmDeleteCategory } from '../store/categoryActions';
import { useCategoriesStore } from '../store/useCategoriesStore';
import { useDialogStore } from '../store/useDialogStore';
import { confirmMoveToBin, useExpensesStore } from '../store/useExpensesStore';
import { flushLogSheetWrites, useLogSheetsStore, deleteSheetWithUndo } from '../store/useLogSheetsStore';
import { confirmMoveToBinPerson, usePeopleStore } from '../store/usePeopleStore';
import { useSnackbarStore } from '../store/useSnackbarStore';
import { deleteLogSheetPhoto } from '../lib/logSheetPhotos';

const when = new Date(2026, 5, 1, 10, 30);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const snack = () => useSnackbarStore.getState();
const liveTotal = () =>
  useExpensesStore.getState().expenses.filter((e) => !e.deletedAt).reduce((sum, e) => sum + e.amount, 0);

async function confirmDialog() {
  useDialogStore.getState().confirm();
  await flush();
}

async function undo() {
  snack().action();
  await flush();
  await flush();
}

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  useExpensesStore.setState({ expenses: [], hydrated: false });
  usePeopleStore.setState({ people: [], hydrated: false });
  useSnackbarStore.getState().hide();
});
afterAll(() => useSnackbarStore.getState().hide());

describe('undo after delete', () => {
  it('expense move to bin shows a snackbar and undo restores it with totals unchanged', async () => {
    const store = useExpensesStore.getState();
    await store.addExpense({ note: 'Tea', category: 'Food', amount: -25000, occurredAt: when, source: 'manual' });
    const id = await store.addExpense({ note: 'Fuel', category: 'Transport', amount: -150000, occurredAt: when, source: 'manual' });
    const before = liveTotal();
    const onDeleted = jest.fn();
    confirmMoveToBin(id, 'Fuel', onDeleted);
    await confirmDialog();
    expect(onDeleted).toHaveBeenCalled();
    expect(useExpensesStore.getState().expenses.find((e) => e.id === id)?.deletedAt).toBeDefined();
    expect(liveTotal()).toBe(before + 150000);
    expect(snack().current?.message).toBe('Expense moved to bin');
    await undo();
    const restored = useExpensesStore.getState().expenses.find((e) => e.id === id)!;
    expect(restored.deletedAt).toBeUndefined();
    expect(restored).toMatchObject({ note: 'Fuel', category: 'Transport', amount: -150000 });
    expect(liveTotal()).toBe(before);
    await useExpensesStore.getState().hydrate();
    expect(useExpensesStore.getState().expenses.find((e) => e.id === id)?.deletedAt).toBeUndefined();
  });

  it('person move to bin can be undone', async () => {
    const id = await usePeopleStore.getState().addPerson('Ali');
    confirmMoveToBinPerson(id, 'Ali');
    await confirmDialog();
    expect(snack().current?.message).toBe('Person moved to bin');
    await undo();
    expect(usePeopleStore.getState().people.find((p) => p.id === id)?.deletedAt).toBeUndefined();
  });

  it('undo restores the same ledger entry record with its id, createdAt and order', async () => {
    const people = usePeopleStore.getState();
    const id = await people.addPerson('Omar');
    await people.addEntry(id, { amount: 500, direction: 'gave', note: 'a', occurredAt: when });
    await people.addEntry(id, { amount: 700, direction: 'received', note: 'b', occurredAt: when });
    const person = () => usePeopleStore.getState().people.find((p) => p.id === id)!;
    const order = person().entries.map((e) => e.id);
    const target = person().entries.find((e) => e.amount === 500)!;
    const createdBefore = (await database.get<Transaction>('transactions').find(target.id)).createdAt.getTime();
    await people.deleteEntry(id, target.id);
    recordTombstone(database, 'transactions', target.id);
    await usePeopleStore.getState().restoreEntry(id, target);
    expect((await loadTombstones(database)).transactions).not.toContain(target.id);
    expect(person().entries.map((e) => e.id)).toEqual(order);
    expect(person().entries.find((e) => e.id === target.id)).toEqual(target);
    const record = await database.get<Transaction>('transactions').find(target.id);
    expect(record._raw._status).not.toBe('deleted');
    expect(record.createdAt.getTime()).toBe(createdBefore);
    await usePeopleStore.getState().restoreEntry(id, target);
    expect(person().entries).toHaveLength(2);
  });

  it('undo falls back to re-creating with the original createdAt when the record is gone', async () => {
    const people = usePeopleStore.getState();
    const id = await people.addPerson('Hina');
    await people.addEntry(id, { amount: 900, direction: 'gave', occurredAt: when });
    const target = usePeopleStore.getState().people.find((p) => p.id === id)!.entries[0];
    const createdBefore = (await database.get<Transaction>('transactions').find(target.id)).createdAt.getTime();
    await people.deleteEntry(id, target.id);
    await database.write(async () => {
      await (await database.get<Transaction>('transactions').find(target.id)).destroyPermanently();
    });
    await usePeopleStore.getState().restoreEntry(id, target);
    const entries = usePeopleStore.getState().people.find((p) => p.id === id)!.entries;
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe(target.id);
    const record = await database.get<Transaction>('transactions').find(entries[0].id);
    expect(record.createdAt.getTime()).toBe(createdBefore);
    expect(entries[0]).toMatchObject({ amount: 900, direction: 'gave', occurredAt: target.occurredAt });
  });

  it('undo is a silent no-op when the person is in the bin', async () => {
    const people = usePeopleStore.getState();
    const id = await people.addPerson('Bilal');
    await people.addEntry(id, { amount: 400, direction: 'gave', occurredAt: when });
    const target = usePeopleStore.getState().people.find((p) => p.id === id)!.entries[0];
    await people.deleteEntry(id, target.id);
    await usePeopleStore.getState().moveToBin(id);
    await expect(usePeopleStore.getState().restoreEntry(id, target)).resolves.toBeUndefined();
    await usePeopleStore.getState().hydrate();
    expect(usePeopleStore.getState().people.find((p) => p.id === id)!.entries).toHaveLength(0);
    await expect(usePeopleStore.getState().restoreEntry('missing', target)).resolves.toBeUndefined();
  });

  it('deleted ledger entry is re-created with the same fields and balance', async () => {
    const people = usePeopleStore.getState();
    const id = await people.addPerson('Sara');
    await people.addEntry(id, { amount: 1000, direction: 'gave', note: 'lunch', occurredAt: when });
    await people.addEntry(id, { amount: 300, direction: 'received', occurredAt: when });
    const person = () => usePeopleStore.getState().people.find((p) => p.id === id)!;
    const before = calculateBalance(person().entries);
    const target = person().entries.find((e) => e.amount === 1000)!;
    await people.deleteEntry(id, target.id);
    expect(calculateBalance(person().entries)).not.toBe(before);
    await usePeopleStore.getState().restoreEntry(id, target);
    expect(calculateBalance(person().entries)).toBe(before);
    expect(person().entries.find((e) => e.amount === 1000)).toMatchObject({
      direction: 'gave',
      note: 'lunch',
      occurredAt: target.occurredAt,
      date: target.date,
    });
  });

  it('deleted category comes back with the same id, look and position', async () => {
    const customs = useCategoriesStore.getState().customs;
    const category = customs[1];
    confirmDeleteCategory(category);
    await confirmDialog();
    expect(useCategoriesStore.getState().customs.some((c) => c.id === category.id)).toBe(false);
    expect(snack().current?.message).toBe('Category deleted');
    await undo();
    expect(useCategoriesStore.getState().customs[1]).toEqual(category);
    expect(useCategoriesStore.getState().customs).toHaveLength(customs.length);
  });

  it('log sheet delete keeps its photo until the snackbar is final, undo restores it', async () => {
    const id = useLogSheetsStore.getState().saveSheet({ title: 'March', rows: [], imageUri: 'file:///doc/p.jpg' } as never);
    await flushLogSheetWrites();
    deleteSheetWithUndo(id);
    await flushLogSheetWrites();
    expect(useLogSheetsStore.getState().sheets.some((s) => s.id === id)).toBe(false);
    expect(deleteLogSheetPhoto).not.toHaveBeenCalled();
    await undo();
    await flushLogSheetWrites();
    expect(useLogSheetsStore.getState().sheets.find((s) => s.id === id)?.title).toBe('March');
    deleteSheetWithUndo(id);
    useSnackbarStore.getState().hide();
    expect(deleteLogSheetPhoto).toHaveBeenCalledWith(id);
  });
});
