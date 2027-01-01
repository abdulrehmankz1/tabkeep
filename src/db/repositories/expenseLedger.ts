import { Model, Q } from '@nozbe/watermelondb';
import {
  payerLedgerFields,
  PayerLedgerFields,
  payerPersonId,
  personPayerRef,
} from '../../lib/expensePayer';
import { forgetTombstone } from '../../lib/sync/tombstones';
import { database } from '../index';
import Expense from '../models/Expense';
import ExpenseAccount from '../models/ExpenseAccount';
import Person from '../models/Person';
import Transaction from '../models/Transaction';

interface LedgerTarget extends PayerLedgerFields {
  personId: string;
  createdAt: Date;
}

interface LedgerOptions {
  linksSynced?: boolean;
}

export interface LedgerCandidates {
  expenseIds: readonly string[];
  entryIds: readonly string[];
}

const transactions = () => database.get<Transaction>('transactions');

async function findPresent<M extends Model>(table: string, id: string): Promise<M | undefined> {
  const [record] = await database.get<M>(table).query(Q.where('id', id)).fetch();
  return record;
}

async function presentPersonId(personId: string | undefined): Promise<string | undefined> {
  return personId ? (await findPresent<Person>('people', personId))?.id : undefined;
}

async function owedPersonId(
  expenseId: string,
  entry: Transaction | undefined,
  linksSynced: boolean,
): Promise<string | undefined> {
  const link = await findPresent<ExpenseAccount>('expense_accounts', expenseId);
  if (entry && (!link || !linksSynced)) return presentPersonId(entry.personId);
  const linkedId = payerPersonId(link?.accountId);
  return (await presentPersonId(linkedId)) ?? (linkedId && presentPersonId(entry?.personId));
}

async function ledgerTarget(
  expenseId: string,
  entry: Transaction | undefined,
  linksSynced: boolean,
): Promise<LedgerTarget | undefined> {
  const expense = await findPresent<Expense>('expenses', expenseId);
  if (!expense || expense.deletedAt !== undefined) return undefined;
  const personId = await owedPersonId(expenseId, entry, linksSynced);
  if (!personId) return undefined;
  return { ...payerLedgerFields(expense), personId, createdAt: expense.createdAt };
}

function matches(entry: Transaction, target: LedgerTarget): boolean {
  return (
    entry.personId === target.personId &&
    entry.amount === target.amount &&
    entry.direction === target.direction &&
    entry.note === target.note &&
    +entry.occurredAt === +target.occurredAt
  );
}

function assign(entry: Transaction, target: LedgerTarget) {
  entry.personId = target.personId;
  entry.amount = target.amount;
  entry.direction = target.direction;
  entry.note = target.note;
  entry.occurredAt = target.occurredAt;
}

async function addEntry(expenseId: string, target: LedgerTarget): Promise<void> {
  const deletedIds = await database.adapter.getDeletedRecords('transactions');
  if (deletedIds.includes(expenseId)) {
    const entry = await transactions().find(expenseId);
    entry._raw._status = 'updated';
    await entry.update((t) => assign(t, target));
    return;
  }
  await transactions().create((t) => {
    t._raw.id = expenseId;
    assign(t, target);
    t.createdAt = target.createdAt;
  });
}

export async function removeLedgerEntry(expenseId: string): Promise<void> {
  await (await findPresent<Transaction>('transactions', expenseId))?.markAsDeleted();
}

export async function reconcileExpenseLedger(
  expenseId: string,
  { linksSynced = true }: LedgerOptions = {},
): Promise<boolean> {
  const entry = await findPresent<Transaction>('transactions', expenseId);
  const target = await ledgerTarget(expenseId, entry, linksSynced);
  if (!target) {
    await entry?.markAsDeleted();
    return false;
  }
  if (!entry) {
    await addEntry(expenseId, target);
    return true;
  }
  if (!matches(entry, target)) await entry.update((t) => assign(t, target));
  return false;
}

export async function writeWithExpenseLedger(
  work: () => Promise<readonly string[]>,
  options?: LedgerOptions,
): Promise<void> {
  const added: string[] = [];
  await database.write(async () => {
    for (const expenseId of await work()) {
      if (await reconcileExpenseLedger(expenseId, options)) added.push(expenseId);
    }
  });
  for (const expenseId of added) await forgetTombstone(database, 'transactions', expenseId);
}

async function presentIds(table: string, ...conditions: Q.Clause[]): Promise<string[]> {
  return (await database.get(table).query(...conditions).fetch()).map((r) => r.id);
}

async function affectedExpenseIds({ expenseIds, entryIds }: LedgerCandidates): Promise<string[]> {
  const ids = [
    ...expenseIds,
    ...(entryIds.length ? await presentIds('expenses', Q.where('id', Q.oneOf([...entryIds]))) : []),
  ];
  if (ids.length === 0) return [];
  const among = Q.where('id', Q.oneOf(ids));
  const paidByPerson = Q.where('account_id', Q.like(`${personPayerRef('')}%`));
  return Array.from(
    new Set([
      ...(await presentIds('expense_accounts', among, paidByPerson)),
      ...(await presentIds('transactions', among)),
    ]),
  );
}

export async function reconcileAffectedLedgers(
  candidates: LedgerCandidates,
  options?: LedgerOptions,
): Promise<void> {
  if (candidates.expenseIds.length + candidates.entryIds.length === 0) return;
  await writeWithExpenseLedger(() => affectedExpenseIds(candidates), options);
}
