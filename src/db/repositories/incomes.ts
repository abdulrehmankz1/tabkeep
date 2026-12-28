import { Model, Q } from '@nozbe/watermelondb';
import { isExpiredInBin } from '../../lib/bin';
import { formatDisplayTime, isoDateFor } from '../../lib/dateGroup';
import { DEFAULT_INCOME_CATEGORY } from '../../lib/incomeCategories';
import type { IncomeItem, IncomeSource } from '../../lib/incomeTotals';
import { database } from '../index';
import { upsertOps } from './upsert';
import Account from '../models/Account';
import Income from '../models/Income';

export interface NewIncomeInput {
  accountId: string;
  amount: number;
  category: string;
  note?: string;
  occurredAt: Date;
  source?: IncomeSource;
}

export type UpdateIncomeInput = Pick<
  NewIncomeInput,
  'accountId' | 'amount' | 'category' | 'note' | 'occurredAt'
>;

export interface RawIncomeRecord {
  id: string;
  accountId: string;
  amount: number;
  category: string;
  note?: string;
  occurredAt: number;
  source: IncomeSource;
  createdAt: number;
  deletedAt?: number;
}

const collection = () => database.get<Income>('incomes');

export function assertPositivePaisas(amount: number) {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Amount must be a positive whole number of paisas.');
  }
}

async function assertAccount(accountId: string) {
  if (typeof accountId !== 'string' || !accountId) throw new Error('Choose an account.');
  const account = await database.get<Account>('accounts').find(accountId);
  if (account.deletedAt !== undefined) throw new Error('Account is in the bin.');
}

function assertValidDate(date: Date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime()))
    throw new Error('Date must be valid.');
}

function cleanCategory(category: string): string {
  return typeof category === 'string' && category.trim()
    ? category.trim()
    : DEFAULT_INCOME_CATEGORY;
}

function cleanNote(note: string | undefined): string | undefined {
  return typeof note === 'string' && note.trim() ? note.trim() : undefined;
}

export function toIncomeItem(record: Income): IncomeItem {
  const occurred = new Date(record.occurredAt);
  return {
    id: record.id,
    accountId: record.accountId,
    amount: record.amount,
    category: record.category,
    note: record.note,
    date: isoDateFor(occurred),
    time: formatDisplayTime(occurred),
    occurredAt: record.occurredAt,
    source: record.source === 'ocr' ? 'ocr' : 'manual',
    createdAt: record.createdAt,
    deletedAt: record.deletedAt,
  };
}

export async function fetchAllIncomes(): Promise<IncomeItem[]> {
  const records = await collection()
    .query(Q.sortBy('occurred_at', Q.desc), Q.sortBy('created_at', Q.desc))
    .fetch();
  return records.map(toIncomeItem);
}

export async function createIncome(
  input: NewIncomeInput,
  createdAt: Date = new Date(),
): Promise<IncomeItem> {
  assertPositivePaisas(input.amount);
  assertValidDate(input.occurredAt);
  let created!: Income;
  await database.write(async () => {
    await assertAccount(input.accountId);
    created = await collection().create((r) => {
      r.accountId = input.accountId;
      r.amount = input.amount;
      r.category = cleanCategory(input.category);
      r.note = cleanNote(input.note);
      r.occurredAt = input.occurredAt.getTime();
      r.source = input.source ?? 'manual';
      r.createdAt = createdAt.getTime();
    });
  });
  return toIncomeItem(created);
}

export async function updateIncome(id: string, input: UpdateIncomeInput): Promise<IncomeItem> {
  assertPositivePaisas(input.amount);
  assertValidDate(input.occurredAt);
  let updated!: Income;
  await database.write(async () => {
    const record = await collection().find(id);
    if (record.deletedAt !== undefined) throw new Error('Income is in the bin.');
    if (input.accountId !== record.accountId) await assertAccount(input.accountId);
    updated = await record.update((r) => {
      r.accountId = input.accountId;
      r.amount = input.amount;
      r.category = cleanCategory(input.category);
      r.note = cleanNote(input.note);
      r.occurredAt = input.occurredAt.getTime();
    });
  });
  return toIncomeItem(updated);
}

export async function renameIncomeCategory(from: string, to: string): Promise<number> {
  if (from === to) return 0;
  const records = await collection().query(Q.where('category', from)).fetch();
  if (records.length === 0) return 0;
  await database.write(async () => {
    await database.batch(
      ...records.map((r) =>
        r.prepareUpdate((x) => {
          x.category = to;
        }),
      ),
    );
  });
  return records.length;
}

export async function moveIncomeToBin(id: string, now: number = Date.now()): Promise<void> {
  await database.write(async () => {
    const record = await collection().find(id);
    if (record.deletedAt !== undefined) return;
    await record.update((r) => {
      r.deletedAt = now;
    });
  });
}

export async function restoreIncome(id: string): Promise<void> {
  await database.write(async () => {
    const record = await collection().find(id);
    if (record.deletedAt === undefined) return;
    await record.update((r) => {
      r.deletedAt = undefined;
    });
  });
}

export async function permanentlyDeleteIncome(id: string): Promise<void> {
  await database.write(async () => {
    const record = await collection().find(id);
    await record.destroyPermanently();
  });
}

export async function purgeExpiredIncomes(): Promise<number> {
  let count = 0;
  await database.write(async () => {
    const binned = await collection()
      .query(Q.where('deleted_at', Q.notEq(null)))
      .fetch();
    const expired = binned.filter((r) => r.deletedAt !== undefined && isExpiredInBin(r.deletedAt));
    count = expired.length;
    if (expired.length === 0) return;
    await database.batch(...expired.map((r) => r.prepareDestroyPermanently()));
  });
  return count;
}

export async function fetchAllIncomesRaw(): Promise<RawIncomeRecord[]> {
  const records = await collection().query().fetch();
  return records.map((r) => ({
    id: r.id,
    accountId: r.accountId,
    amount: r.amount,
    category: r.category,
    note: r.note,
    occurredAt: r.occurredAt,
    source: r.source === 'ocr' ? 'ocr' : 'manual',
    createdAt: r.createdAt,
    deletedAt: r.deletedAt,
  }));
}

export async function prepareReplaceAllIncomes(records: RawIncomeRecord[]): Promise<Model[]> {
  const existing = await collection().query().fetch();
  const seen = new Set<string>();
  const fresh = records.filter((r) => !seen.has(r.id) && !!seen.add(r.id));
  return upsertOps(collection(), existing, fresh, (r, input) => {
    r.accountId = input.accountId;
    r.amount = input.amount;
    r.category = cleanCategory(input.category);
    r.note = cleanNote(input.note);
    r.occurredAt = input.occurredAt;
    r.source = input.source === 'ocr' ? 'ocr' : 'manual';
    r.createdAt = input.createdAt;
    r.deletedAt = input.deletedAt ?? undefined;
  });
}
