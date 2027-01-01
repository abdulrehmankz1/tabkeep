import { Model, Q } from '@nozbe/watermelondb';
import type { AccountItem, ExpenseLink, TransferItem } from '../../lib/accountBalance';
import { defaultAccountId, isUsableAccount } from '../../lib/accountBalance';
import {
  ACCOUNT_KIND_META,
  accountColorOrDefault,
  accountIconOrDefault,
  accountKindOrOther,
  type AccountKind,
  cleanAccountName,
  MAX_ACCOUNTS,
  PRIMARY_ACCOUNT_ID,
  PRIMARY_ACCOUNT_NAME,
  validateAccountName,
} from '../../lib/accountMeta';
import { isExpiredInBin } from '../../lib/bin';
import { formatDisplayTime, isoDateFor } from '../../lib/dateGroup';
import { movementFromTransfer } from '../../lib/entryMovement';
import { payerPersonId } from '../../lib/expensePayer';
import { forgetTombstone } from '../../lib/sync/tombstones';
import { database } from '../index';
import Account from '../models/Account';
import ExpenseAccount from '../models/ExpenseAccount';
import Person from '../models/Person';
import Transfer from '../models/Transfer';
import { removeLedgerEntry, writeWithExpenseLedger } from './expenseLedger';
import { assertPositivePaisas } from './incomes';
import { claimAllColumns, reviveForReplace } from './revive';
import { upsertOps } from './upsert';

export interface NewAccountInput {
  name: string;
  kind: AccountKind;
  icon?: string;
  color?: string;
  openingBalance?: number;
  balanceStartAt?: number;
  isDefault?: boolean;
}

export type AccountPatch = Partial<Omit<NewAccountInput, 'isDefault'>>;

export interface NewTransferInput {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  note?: string;
  occurredAt: Date;
}

export interface RawAccountRecord {
  id: string;
  name: string;
  kind: AccountKind;
  icon: string;
  color: string;
  openingBalance: number;
  balanceStartAt: number;
  isDefault: boolean;
  archived: boolean;
  sortOrder: number;
  createdAt: number;
  deletedAt?: number;
}

export interface RawTransferRecord {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  note?: string;
  occurredAt: number;
  createdAt: number;
  deletedAt?: number;
}

export type RawExpenseLinkRecord = ExpenseLink;

const accounts = () => database.get<Account>('accounts');
const transfers = () => database.get<Transfer>('transfers');
const links = () => database.get<ExpenseAccount>('expense_accounts');

function assertPaisasInteger(amount: number) {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount))
    throw new Error('Amount must be a whole number of paisas.');
}

function assertTime(ms: number) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0)
    throw new Error('Date must be valid.');
}

function cleanNote(note: string | undefined): string | undefined {
  return typeof note === 'string' && note.trim() ? note.trim() : undefined;
}

export function toAccountItem(r: Account): AccountItem {
  const kind = accountKindOrOther(r.kind);
  return {
    id: r.id,
    name: r.name,
    kind,
    icon: accountIconOrDefault(r.icon, kind),
    color: accountColorOrDefault(r.color, kind),
    openingBalance: r.openingBalance ?? 0,
    balanceStartAt: r.balanceStartAt ?? r.createdAt,
    isDefault: r.isDefault,
    archived: r.archived,
    sortOrder: r.sortOrder,
    createdAt: r.createdAt,
    deletedAt: r.deletedAt,
  };
}

export function toTransferItem(r: Transfer): TransferItem {
  const occurred = new Date(r.occurredAt);
  return {
    id: r.id,
    fromAccountId: r.fromAccountId,
    toAccountId: r.toAccountId,
    amount: r.amount,
    note: r.note,
    date: isoDateFor(occurred),
    time: formatDisplayTime(occurred),
    occurredAt: r.occurredAt,
    createdAt: r.createdAt,
    deletedAt: r.deletedAt,
  };
}

const toLink = (r: ExpenseAccount): ExpenseLink => ({
  expenseId: r.expenseId,
  accountId: r.accountId,
  createdAt: r.createdAt,
});

export async function fetchAllAccounts(): Promise<AccountItem[]> {
  return (await accounts().query().fetch()).map(toAccountItem);
}

const isMovement = (r: Transfer) => movementFromTransfer(r) !== undefined;
const isListedTransfer = (r: Transfer) => r.deletedAt === undefined || !isMovement(r);

async function findOrdinaryTransfer(id: string): Promise<Transfer> {
  const record = await transfers().find(id);
  if (isMovement(record)) throw new Error('Transfer belongs to a person entry.');
  return record;
}

export async function fetchAllTransfers(): Promise<TransferItem[]> {
  const records = await transfers()
    .query(Q.sortBy('occurred_at', Q.desc), Q.sortBy('created_at', Q.desc))
    .fetch();
  return records.filter(isListedTransfer).map(toTransferItem);
}

export async function fetchAllExpenseLinks(): Promise<ExpenseLink[]> {
  return (await links().query().fetch()).map(toLink);
}

export async function ensureDefaultAccount(now: number = Date.now()): Promise<boolean> {
  let seeded = false;
  await database.write(async () => {
    if ((await accounts().query().fetchCount()) > 0) return;
    try {
      await accounts().find(PRIMARY_ACCOUNT_ID);
      return;
    } catch {}
    await accounts().create((a) => {
      a._raw.id = PRIMARY_ACCOUNT_ID;
      a.name = PRIMARY_ACCOUNT_NAME;
      a.kind = 'cash';
      a.icon = ACCOUNT_KIND_META.cash.icon;
      a.color = ACCOUNT_KIND_META.cash.color;
      a.openingBalance = 0;
      a.balanceStartAt = now;
      a.isDefault = true;
      a.archived = false;
      a.sortOrder = 0;
      a.createdAt = now;
    });
    seeded = true;
  });
  return seeded;
}

async function allAccounts(): Promise<Account[]> {
  return accounts().query().fetch();
}

async function findLiveAccount(id: string): Promise<Account> {
  const record = await accounts().find(id);
  if (record.deletedAt !== undefined) throw new Error('Account is in the bin.');
  return record;
}

function nameOrThrow(raw: unknown, existing: AccountItem[], selfId?: string): string {
  const error = validateAccountName(raw, existing, selfId);
  if (error === 'empty') throw new Error('Account name is required.');
  if (error === 'tooLong') throw new Error('Account name is too long.');
  if (error === 'duplicate') throw new Error('An account with this name already exists.');
  return cleanAccountName(raw);
}

export async function createAccount(
  input: NewAccountInput,
  createdAt: Date = new Date(),
): Promise<AccountItem> {
  const opening = input.openingBalance ?? 0;
  assertPaisasInteger(opening);
  const start = input.balanceStartAt ?? createdAt.getTime();
  assertTime(start);
  const kind = accountKindOrOther(input.kind);
  let created!: Account;
  await database.write(async () => {
    const existing = await allAccounts();
    const items = existing.map(toAccountItem);
    if (items.filter((a) => !a.deletedAt).length >= MAX_ACCOUNTS)
      throw new Error('Too many accounts.');
    const name = nameOrThrow(input.name, items);
    const makeDefault = input.isDefault === true || !items.some(isUsableAccount);
    const ops: Model[] = makeDefault
      ? existing
          .filter((a) => a.isDefault)
          .map((a) => a.prepareUpdate((x) => (x.isDefault = false)))
      : [];
    created = accounts().prepareCreate((a) => {
      a.name = name;
      a.kind = kind;
      a.icon = accountIconOrDefault(input.icon, kind);
      a.color = accountColorOrDefault(input.color, kind);
      a.openingBalance = opening;
      a.balanceStartAt = start;
      a.isDefault = makeDefault;
      a.archived = false;
      a.sortOrder = items.reduce((max, x) => Math.max(max, x.sortOrder), 0) + 1;
      a.createdAt = createdAt.getTime();
    });
    await database.batch(...ops, created);
  });
  return toAccountItem(created);
}

export async function updateAccount(id: string, patch: AccountPatch): Promise<AccountItem> {
  if (patch.openingBalance !== undefined) assertPaisasInteger(patch.openingBalance);
  if (patch.balanceStartAt !== undefined) assertTime(patch.balanceStartAt);
  let updated!: Account;
  await database.write(async () => {
    const record = await findLiveAccount(id);
    const name =
      patch.name !== undefined
        ? nameOrThrow(patch.name, (await allAccounts()).map(toAccountItem), id)
        : undefined;
    const kind = patch.kind !== undefined ? accountKindOrOther(patch.kind) : record.kind;
    updated = await record.update((a) => {
      if (name !== undefined) a.name = name;
      if (patch.kind !== undefined) a.kind = kind;
      if (patch.icon !== undefined) a.icon = accountIconOrDefault(patch.icon, kind);
      if (patch.color !== undefined) a.color = accountColorOrDefault(patch.color, kind);
      if (patch.openingBalance !== undefined) a.openingBalance = patch.openingBalance;
      if (patch.balanceStartAt !== undefined) a.balanceStartAt = patch.balanceStartAt;
    });
  });
  return toAccountItem(updated);
}

function defaultFlagOps(all: Account[], nextDefaultId: string | undefined): Model[] {
  return all
    .filter((a) => a.isDefault !== (a.id === nextDefaultId))
    .map((a) => a.prepareUpdate((x) => (x.isDefault = a.id === nextDefaultId)));
}

export async function setDefaultAccount(id: string): Promise<void> {
  await database.write(async () => {
    const target = await findLiveAccount(id);
    if (target.archived) throw new Error('Archived accounts cannot be the default.');
    const ops = defaultFlagOps(await allAccounts(), id);
    if (ops.length) await database.batch(...ops);
  });
}

async function retireAccount(id: string, change: (a: Account) => void): Promise<void> {
  await database.write(async () => {
    const all = await allAccounts();
    const target = all.find((a) => a.id === id);
    if (!target) throw new Error('Account not found.');
    const remaining = all.map(toAccountItem).filter((a) => a.id !== id && isUsableAccount(a));
    if (remaining.length === 0) throw new Error('Keep at least one account.');
    const nextDefault = target.isDefault
      ? defaultAccountId(remaining)
      : all.find((a) => a.isDefault && a.id !== id)?.id;
    const ops = defaultFlagOps(
      all.filter((a) => a.id !== id),
      nextDefault ?? defaultAccountId(remaining),
    );
    await database.batch(
      ...ops,
      target.prepareUpdate((a) => {
        change(a);
        a.isDefault = false;
      }),
    );
  });
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  if (archived) {
    await retireAccount(id, (a) => (a.archived = true));
    return;
  }
  await database.write(async () => {
    const record = await findLiveAccount(id);
    if (!record.archived) return;
    await record.update((a) => (a.archived = false));
  });
}

export async function moveAccountToBin(id: string, now: number = Date.now()): Promise<void> {
  const record = await accounts().find(id);
  if (record.deletedAt !== undefined) return;
  await retireAccount(id, (a) => (a.deletedAt = now));
}

export async function restoreAccount(id: string): Promise<void> {
  await database.write(async () => {
    const record = await accounts().find(id);
    if (record.deletedAt === undefined) return;
    const usable = (await allAccounts()).map(toAccountItem).filter(isUsableAccount);
    await record.update((a) => {
      a.deletedAt = undefined;
      if (usable.length === 0) {
        a.archived = false;
        a.isDefault = true;
      }
    });
  });
}

export async function permanentlyDeleteAccount(id: string): Promise<void> {
  await database.write(async () => {
    const record = await accounts().find(id);
    if (record.deletedAt === undefined) throw new Error('Move the account to the bin first.');
    await record.destroyPermanently();
  });
}

export async function purgeExpiredAccounts(): Promise<number> {
  let count = 0;
  await database.write(async () => {
    const binnedAccounts = (
      await accounts()
        .query(Q.where('deleted_at', Q.notEq(null)))
        .fetch()
    ).filter((r) => r.deletedAt !== undefined && isExpiredInBin(r.deletedAt));
    const binnedTransfers = (
      await transfers()
        .query(Q.where('deleted_at', Q.notEq(null)))
        .fetch()
    ).filter((r) => r.deletedAt !== undefined && isExpiredInBin(r.deletedAt) && !isMovement(r));
    count = binnedAccounts.length + binnedTransfers.length;
    if (count === 0) return;
    await database.batch(
      ...[...binnedAccounts, ...binnedTransfers].map((r) => r.prepareDestroyPermanently()),
    );
  });
  return count;
}

async function assertTransferAccounts(fromId: string, toId: string) {
  if (fromId === toId) throw new Error('Choose two different accounts.');
  await findLiveAccount(fromId);
  await findLiveAccount(toId);
}

function transferTime(date: Date): number {
  const ms = date instanceof Date ? date.getTime() : NaN;
  assertTime(ms);
  return ms;
}

export async function createTransfer(
  input: NewTransferInput,
  createdAt: Date = new Date(),
): Promise<TransferItem> {
  assertPositivePaisas(input.amount);
  const occurredAt = transferTime(input.occurredAt);
  let created!: Transfer;
  await database.write(async () => {
    await assertTransferAccounts(input.fromAccountId, input.toAccountId);
    created = await transfers().create((t) => {
      t.fromAccountId = input.fromAccountId;
      t.toAccountId = input.toAccountId;
      t.amount = input.amount;
      t.note = cleanNote(input.note);
      t.occurredAt = occurredAt;
      t.createdAt = createdAt.getTime();
    });
  });
  return toTransferItem(created);
}

export async function updateTransfer(id: string, input: NewTransferInput): Promise<TransferItem> {
  assertPositivePaisas(input.amount);
  const occurredAt = transferTime(input.occurredAt);
  let updated!: Transfer;
  await database.write(async () => {
    const record = await findOrdinaryTransfer(id);
    if (record.deletedAt !== undefined) throw new Error('Transfer is in the bin.');
    await assertTransferAccounts(input.fromAccountId, input.toAccountId);
    updated = await record.update((t) => {
      t.fromAccountId = input.fromAccountId;
      t.toAccountId = input.toAccountId;
      t.amount = input.amount;
      t.note = cleanNote(input.note);
      t.occurredAt = occurredAt;
    });
  });
  return toTransferItem(updated);
}

export async function moveTransferToBin(id: string, now: number = Date.now()): Promise<void> {
  await database.write(async () => {
    const record = await findOrdinaryTransfer(id);
    if (record.deletedAt !== undefined) return;
    await record.update((t) => (t.deletedAt = now));
  });
}

export async function restoreTransfer(id: string): Promise<void> {
  await database.write(async () => {
    const record = await findOrdinaryTransfer(id);
    if (record.deletedAt === undefined) return;
    await record.update((t) => (t.deletedAt = undefined));
  });
}

export async function permanentlyDeleteTransfer(id: string): Promise<void> {
  await database.write(async () => {
    await (await findOrdinaryTransfer(id)).destroyPermanently();
  });
}

async function assertLivePayer(payerRef: string): Promise<void> {
  const personId = payerPersonId(payerRef);
  if (personId === undefined) {
    await findLiveAccount(payerRef);
    return;
  }
  const person = await database.get<Person>('people').find(personId);
  if (person.deletedAt !== undefined) throw new Error('Person is in the bin.');
}

export async function setExpenseAccount(
  expenseId: string,
  payerRef: string,
  now: number = Date.now(),
): Promise<ExpenseLink> {
  if (typeof expenseId !== 'string' || !expenseId) throw new Error('Expense is required.');
  let link!: ExpenseAccount;
  let revived = false;
  await writeWithExpenseLedger(async () => {
    await assertLivePayer(payerRef);
    await database.get('expenses').find(expenseId);
    let existing: ExpenseAccount | undefined;
    try {
      existing = await links().find(expenseId);
    } catch {
      existing = undefined;
    }
    if (existing) {
      link =
        existing.accountId === payerRef
          ? existing
          : await existing.update((l) => (l.accountId = payerRef));
      return [expenseId];
    }
    link = await links().create((l) => {
      l._raw.id = expenseId;
      l.expenseId = expenseId;
      l.accountId = payerRef;
      l.createdAt = now;
    });
    revived = true;
    return [expenseId];
  });
  if (revived) await forgetTombstone(database, 'expense_accounts', expenseId);
  return toLink(link);
}

export async function clearExpenseAccount(expenseId: string): Promise<void> {
  await database.write(async () => {
    try {
      await (await links().find(expenseId)).destroyPermanently();
    } catch {}
    await removeLedgerEntry(expenseId);
  });
}

export async function pruneOrphanExpenseLinks(): Promise<number> {
  let count = 0;
  await database.write(async () => {
    const all = await links().query().fetch();
    if (all.length === 0) return;
    const ids = all.map((l) => l.expenseId);
    const alive = new Set(
      (
        await database
          .get('expenses')
          .query(Q.where('id', Q.oneOf(ids)))
          .fetch()
      ).map((e) => e.id),
    );
    const orphans = all.filter((l) => !alive.has(l.expenseId));
    count = orphans.length;
    if (count) await database.batch(...orphans.map((l) => l.prepareDestroyPermanently()));
  });
  return count;
}

export async function fetchAllAccountsRaw(): Promise<RawAccountRecord[]> {
  return (await accounts().query().fetch()).map((r) => ({ ...toAccountItem(r) }));
}

export async function fetchAllTransfersRaw(): Promise<RawTransferRecord[]> {
  return (await transfers().query().fetch()).filter(isListedTransfer).map((r) => ({
    id: r.id,
    fromAccountId: r.fromAccountId,
    toAccountId: r.toAccountId,
    amount: r.amount,
    note: r.note,
    occurredAt: r.occurredAt,
    createdAt: r.createdAt,
    deletedAt: r.deletedAt,
  }));
}

function uniqueById<T extends { id: string }>(records: readonly T[]): T[] {
  const seen = new Set<string>();
  return records.filter((r) => !seen.has(r.id) && !!seen.add(r.id));
}

export async function prepareReplaceAllAccounts(
  accountRecords: RawAccountRecord[],
  transferRecords: RawTransferRecord[],
): Promise<Model[]> {
  const [existingAccounts, existingTransfers] = await Promise.all([
    accounts().query().fetch(),
    transfers().query().fetch(),
  ]);
  const fresh = uniqueById(accountRecords);
  const freshTransfers = uniqueById(transferRecords);
  const movementIds = new Set(
    freshTransfers.filter((t) => movementFromTransfer(t)).map((t) => t.id),
  );
  const revivedTransfers = await reviveForReplace<Transfer>('transfers', [...movementIds]);
  const usable = fresh.filter((a) => !a.deletedAt && !a.archived);
  const defaultId = usable.find((a) => a.isDefault)?.id ?? usable[0]?.id;
  const writeAccount = (a: Account, input: RawAccountRecord) => {
    const kind = accountKindOrOther(input.kind);
    a.name = cleanAccountName(input.name) || PRIMARY_ACCOUNT_NAME;
    a.kind = kind;
    a.icon = accountIconOrDefault(input.icon, kind);
    a.color = accountColorOrDefault(input.color, kind);
    a.openingBalance = input.openingBalance;
    a.balanceStartAt = input.balanceStartAt;
    a.isDefault = input.id === defaultId;
    a.archived = input.archived === true;
    a.sortOrder = Number.isFinite(input.sortOrder) ? input.sortOrder : 0;
    a.createdAt = input.createdAt;
    a.deletedAt = input.deletedAt ?? undefined;
  };
  const writeTransfer = (t: Transfer, input: RawTransferRecord) => {
    t.fromAccountId = input.fromAccountId;
    t.toAccountId = input.toAccountId;
    t.amount = input.amount;
    t.note = cleanNote(input.note);
    t.occurredAt = input.occurredAt;
    t.createdAt = input.createdAt;
    t.deletedAt = input.deletedAt ?? undefined;
    if (movementIds.has(input.id)) claimAllColumns(t);
  };
  return [
    ...upsertOps(accounts(), existingAccounts, fresh, writeAccount),
    ...upsertOps(
      transfers(),
      [...existingTransfers, ...revivedTransfers],
      freshTransfers,
      writeTransfer,
    ),
  ];
}

export async function prepareReplaceExpenseLinks(
  records: RawExpenseLinkRecord[],
): Promise<Model[]> {
  const existing = await links().query().fetch();
  const fresh = uniqueById(records.map((r) => ({ ...r, id: r.expenseId })));
  return upsertOps(links(), existing, fresh, (l, input) => {
    l.expenseId = input.expenseId;
    l.accountId = input.accountId;
    l.createdAt = input.createdAt;
  });
}
