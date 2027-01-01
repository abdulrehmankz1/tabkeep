import { Model, Q } from '@nozbe/watermelondb';
import { MockExpense } from '../../data/mockExpenses';
import { isExpiredInBin } from '../../lib/bin';
import { DEFAULT_CATEGORIES, resolveCategory } from '../../lib/categories';
import { dateGroupFor, isoDateFor, formatDisplayTime } from '../../lib/dateGroup';
import { database } from '../index';
import Expense from '../models/Expense';
import { writeWithExpenseLedger } from './expenseLedger';

export interface NewExpenseInput {
  note: string;
  category: string;
  amount: number; // integer paisas, negative for spend
  occurredAt: Date;
  source: 'manual' | 'ocr';
  receiptImage?: string;
}

export interface RawExpenseRecord {
  amount: number;
  category: string;
  note?: string;
  occurredAt: string; // ISO
  source: 'manual' | 'ocr';
  receiptImage?: string;
  createdAt: string; // ISO
  deletedAt?: number;
}

const collection = () => database.get<Expense>('expenses');

function assertPaisas(amount: number) {
  if (!Number.isSafeInteger(amount)) throw new Error('Amount must be a whole number of paisas.');
}

function toMockExpense(record: Expense): MockExpense {
  const meta = resolveCategory(record.category, DEFAULT_CATEGORIES, false);
  return {
    id: record.id,
    note: record.note ?? record.category,
    time: formatDisplayTime(record.occurredAt),
    dateGroup: dateGroupFor(record.occurredAt),
    date: isoDateFor(record.occurredAt),
    occurredAt: +record.occurredAt,
    amount: record.amount,
    color: meta.chipColor,
    icon: meta.icon,
    category: record.category,
    source: record.source,
    receiptImage: record.receiptImage,
    deletedAt: record.deletedAt,
  };
}

export async function fetchAllExpenses(): Promise<MockExpense[]> {
  const records = await collection().query(Q.sortBy('created_at', Q.desc)).fetch();
  return records.map(toMockExpense);
}

export async function createExpense(
  input: NewExpenseInput,
  createdAt: Date = new Date(),
): Promise<MockExpense> {
  assertPaisas(input.amount);
  let created!: Expense;
  await database.write(async () => {
    created = await collection().create((e) => {
      e.amount = input.amount;
      e.category = input.category;
      e.note = input.note;
      e.occurredAt = input.occurredAt;
      e.source = input.source;
      e.receiptImage = input.receiptImage;
      e.createdAt = createdAt;
    });
  });
  return toMockExpense(created);
}

export type UpdateExpenseInput = Pick<
  NewExpenseInput,
  'note' | 'category' | 'amount' | 'occurredAt'
>;

export async function updateExpense(id: string, input: UpdateExpenseInput): Promise<MockExpense> {
  assertPaisas(input.amount);
  let updated!: Expense;
  await writeWithExpenseLedger(async () => {
    const record = await collection().find(id);
    updated = await record.update((e) => {
      e.amount = input.amount;
      e.category = input.category;
      e.note = input.note;
      e.occurredAt = input.occurredAt;
    });
    return [id];
  });
  return toMockExpense(updated);
}

export async function renameExpenseCategory(from: string, to: string): Promise<number> {
  if (from === to) return 0;
  const records = await collection().query(Q.where('category', from)).fetch();
  if (records.length === 0) return 0;
  await database.write(async () => {
    await database.batch(
      ...records.map((r) =>
        r.prepareUpdate((e) => {
          e.category = to;
        }),
      ),
    );
  });
  return records.length;
}

export async function moveExpenseToBin(id: string): Promise<void> {
  await writeWithExpenseLedger(async () => {
    const record = await collection().find(id);
    await record.update((e) => {
      e.deletedAt = Date.now();
    });
    return [id];
  });
}

export async function restoreExpense(id: string): Promise<void> {
  await writeWithExpenseLedger(async () => {
    const record = await collection().find(id);
    await record.update((e) => {
      e.deletedAt = undefined;
    });
    return [id];
  });
}

export async function permanentlyDeleteExpense(id: string): Promise<void> {
  await writeWithExpenseLedger(async () => {
    const record = await collection().find(id);
    await record.destroyPermanently();
    return [id];
  });
}

export async function purgeExpiredExpenses(): Promise<void> {
  await writeWithExpenseLedger(async () => {
    const binned = await collection()
      .query(Q.where('deleted_at', Q.notEq(null)))
      .fetch();
    const expired = binned.filter((r) => r.deletedAt !== undefined && isExpiredInBin(r.deletedAt));
    if (expired.length === 0) return [];
    const ids = expired.map((r) => r.id);
    await database.batch(...expired.map((r) => r.prepareDestroyPermanently()));
    return ids;
  });
}

function toRawExpense(r: Expense): RawExpenseRecord {
  return {
    amount: r.amount,
    category: r.category,
    note: r.note,
    occurredAt: r.occurredAt.toISOString(),
    source: r.source,
    receiptImage: r.receiptImage,
    createdAt: r.createdAt.toISOString(),
    deletedAt: r.deletedAt,
  };
}

export async function fetchAllExpensesRaw(): Promise<RawExpenseRecord[]> {
  const records = await collection().query().fetch();
  return records.map(toRawExpense);
}

export async function fetchAllExpensesRawWithIds(): Promise<(RawExpenseRecord & { id: string })[]> {
  const records = await collection().query().fetch();
  return records.map((r) => ({ id: r.id, ...toRawExpense(r) }));
}

// Prepared ops that wipe and recreate all expenses; run inside a database.write via database.batch.
export async function prepareReplaceAllExpenses(records: RawExpenseRecord[]): Promise<Model[]> {
  const existing = await collection().query().fetch();
  return [
    ...existing.map((r) => r.prepareDestroyPermanently()),
    ...records.map((input) =>
      collection().prepareCreate((e) => {
        e.amount = input.amount;
        e.category = input.category;
        e.note = input.note;
        e.occurredAt = new Date(input.occurredAt);
        e.source = input.source;
        e.receiptImage = input.receiptImage;
        e.createdAt = new Date(input.createdAt);
        e.deletedAt = input.deletedAt;
      }),
    ),
  ];
}

export async function replaceAllExpenses(records: RawExpenseRecord[]): Promise<void> {
  await database.write(async () => {
    await database.batch(await prepareReplaceAllExpenses(records));
  });
}
