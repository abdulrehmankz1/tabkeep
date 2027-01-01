import { Model, Q } from '@nozbe/watermelondb';
import randomId from '@nozbe/watermelondb/utils/common/randomId';
import { MockPerson, PersonEntry } from '../../data/mockPeople';
import { isExpiredInBin } from '../../lib/bin';
import { formatDisplayTime, isoDateFor } from '../../lib/dateGroup';
import { incomingEntryId } from '../../lib/incomingEntryId';
import { forgetTombstone, markRevived } from '../../lib/sync/tombstones';
import { database } from '../index';
import Person from '../models/Person';
import Transaction from '../models/Transaction';
import { upsertOps } from './upsert';

export interface NewEntryInput {
  amount: number; // integer paisas
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: Date;
}

export interface RawEntryRecord {
  id?: string;
  amount: number;
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: string; // ISO
  createdAt: string; // ISO
}

export interface RawPersonRecord {
  name: string;
  phone?: string;
  createdAt: string; // ISO
  deletedAt?: number;
  entries: RawEntryRecord[];
}

export type RestorableEntryRecord = RawEntryRecord;
export type RestorablePersonRecord = Omit<RawPersonRecord, 'entries'> & {
  entries: RestorableEntryRecord[];
};

export type WithId<T> = T & { id: string };
export type RawPersonRecordWithIds = WithId<Omit<RawPersonRecord, 'entries'>> & {
  entries: WithId<RawEntryRecord>[];
};

const people = () => database.get<Person>('people');
const transactions = () => database.get<Transaction>('transactions');

function toEntry(record: Transaction): PersonEntry {
  return {
    id: record.id,
    amount: record.amount,
    direction: record.direction,
    note: record.note,
    date: isoDateFor(record.occurredAt),
    time: formatDisplayTime(record.occurredAt),
    occurredAt: record.occurredAt.getTime(),
  };
}

export async function fetchAllPeople(): Promise<MockPerson[]> {
  const [personRecords, entryRecords] = await Promise.all([
    people().query(Q.sortBy('created_at', Q.desc)).fetch(),
    transactions().query(Q.sortBy('occurred_at', Q.desc), Q.sortBy('created_at', Q.desc)).fetch(),
  ]);

  const entriesByPerson = new Map<string, PersonEntry[]>();
  for (const record of entryRecords) {
    const list = entriesByPerson.get(record.personId) ?? [];
    list.push(toEntry(record));
    entriesByPerson.set(record.personId, list);
  }

  return personRecords.map((record) => ({
    id: record.id,
    name: record.name,
    phone: record.phone,
    entries: entriesByPerson.get(record.id) ?? [],
    deletedAt: record.deletedAt,
  }));
}

export async function createPerson(name: string, phone?: string, createdAt: Date = new Date()): Promise<MockPerson> {
  let created!: Person;
  await database.write(async () => {
    created = await people().create((p) => {
      p.name = name;
      p.phone = phone;
      p.createdAt = createdAt;
    });
  });
  return { id: created.id, name: created.name, phone: created.phone, entries: [] };
}

export const PERSON_NAME_MAX_LENGTH = 60;

export interface PersonPatch {
  name: string;
  phone?: string;
}

export async function updatePersonRecord(personId: string, patch: PersonPatch): Promise<void> {
  if (!patch || typeof patch !== 'object') throw new Error('Person patch is required.');
  if (typeof patch.name !== 'string') throw new Error('Name must be text.');
  if (patch.phone !== undefined && patch.phone !== null && typeof patch.phone !== 'string') {
    throw new Error('Phone must be text.');
  }
  const name = patch.name.trim();
  if (!name) throw new Error('Name is required.');
  if (name.length > PERSON_NAME_MAX_LENGTH) throw new Error(`Name must be at most ${PERSON_NAME_MAX_LENGTH} characters.`);
  const phone = patch.phone?.trim() || undefined;
  await database.write(async () => {
    const record = await people().find(personId);
    if (record.deletedAt !== undefined) throw new Error('Person is in the bin.');
    await record.update((p) => {
      p.name = name;
      p.phone = phone;
    });
  });
}

function assertPaisas(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Amount must be a whole number of paisas.');
}

export async function createEntry(
  personId: string,
  input: NewEntryInput,
  createdAt: Date = new Date(),
): Promise<PersonEntry> {
  assertPaisas(input.amount);
  let created!: Transaction;
  await database.write(async () => {
    await people().find(personId);
    created = await transactions().create((t) => {
      t.personId = personId;
      t.amount = input.amount;
      t.direction = input.direction;
      t.note = input.note;
      t.occurredAt = input.occurredAt;
      t.createdAt = createdAt;
    });
  });
  return toEntry(created);
}

export interface EntryPatch {
  amount: number;
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: number;
}

function validatePatch(patch: EntryPatch) {
  if (!patch || typeof patch !== 'object') throw new Error('Entry patch is required.');
  if (typeof patch.amount !== 'number' || !Number.isSafeInteger(patch.amount) || patch.amount <= 0) {
    throw new Error('Amount must be a positive whole number of paisas.');
  }
  if (patch.direction !== 'gave' && patch.direction !== 'received') {
    throw new Error('Direction must be "gave" or "received".');
  }
  if (typeof patch.occurredAt !== 'number' || !Number.isFinite(patch.occurredAt) || Number.isNaN(new Date(patch.occurredAt).getTime())) {
    throw new Error('Date must be a valid timestamp.');
  }
  if (patch.note !== undefined && patch.note !== null && typeof patch.note !== 'string') {
    throw new Error('Note must be text.');
  }
}

async function findLiveEntry(personId: string, entryId: string): Promise<Transaction> {
  const person = await people().find(personId);
  if (person.deletedAt !== undefined) throw new Error('Person is in the bin.');
  const entry = await transactions().find(entryId);
  if (entry._raw._status === 'deleted') throw new Error('Entry was already deleted.');
  if (entry.personId !== personId) throw new Error('Entry does not belong to this person.');
  return entry;
}

export async function updateEntryRecord(personId: string, entryId: string, patch: EntryPatch): Promise<PersonEntry> {
  validatePatch(patch);
  const note = patch.note?.trim() || undefined;
  let updated!: Transaction;
  await database.write(async () => {
    const entry = await findLiveEntry(personId, entryId);
    updated = await entry.update((t) => {
      t.amount = patch.amount;
      t.direction = patch.direction;
      t.note = note;
      t.occurredAt = new Date(patch.occurredAt);
    });
  });
  return toEntry(updated);
}

const deletedEntryCreatedAt = new Map<string, number>();

export async function deleteEntryRecord(personId: string, entryId: string): Promise<void> {
  await database.write(async () => {
    const entry = await findLiveEntry(personId, entryId);
    deletedEntryCreatedAt.set(entryId, entry.createdAt.getTime());
    await entry.markAsDeleted();
  });
}

function reviveEntry(entry: Transaction, write: (t: Transaction) => void = () => {}): Promise<Transaction> {
  entry._raw._status = 'created';
  return entry.update(write);
}

export interface RestorableEntry {
  id: string;
  amount: number;
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: number;
}

export async function restoreEntryRecord(personId: string, entry: RestorableEntry): Promise<boolean> {
  let restored = false;
  await database.write(async () => {
    let person: Person;
    try {
      person = await people().find(personId);
    } catch {
      return;
    }
    if (person.deletedAt !== undefined) return;
    let existing: Transaction | undefined;
    try {
      existing = await transactions().find(entry.id);
    } catch {
      existing = undefined;
    }
    if (existing && existing.personId !== personId) return;
    if (existing && existing._raw._status !== 'deleted') return;
    await markRevived(database, 'transactions', [entry.id]);
    if (existing) {
      await reviveEntry(existing);
      restored = true;
      return;
    }
    assertPaisas(entry.amount);
    await transactions().create((t) => {
      t._raw.id = entry.id;
      t.personId = personId;
      t.amount = entry.amount;
      t.direction = entry.direction;
      t.note = entry.note;
      t.occurredAt = new Date(entry.occurredAt);
      t.createdAt = new Date(deletedEntryCreatedAt.get(entry.id) ?? entry.occurredAt);
    });
    restored = true;
  });
  if (!restored) return false;
  deletedEntryCreatedAt.delete(entry.id);
  await forgetTombstone(database, 'transactions', entry.id);
  return true;
}

export interface IncomingEntryInput {
  amount: number;
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: number;
}

export { incomingEntryId };

export async function addIncomingEntryRecord(
  personId: string,
  requestId: string,
  input: IncomingEntryInput,
): Promise<'added' | 'alreadyAdded'> {
  if (!requestId) throw new Error('Request id is required.');
  validatePatch(input);
  const id = incomingEntryId(requestId);
  let added = false;
  await database.write(async () => {
    const [existing] = await transactions().query(Q.where('id', id)).fetch();
    if (existing) return;
    const person = await people().find(personId);
    if (person.deletedAt !== undefined) throw new Error('Person is in the bin.');
    const write = (t: Transaction) => {
      t.personId = personId;
      t.amount = input.amount;
      t.direction = input.direction;
      t.note = input.note?.trim() || undefined;
      t.occurredAt = new Date(input.occurredAt);
      t.createdAt = new Date();
    };
    await markRevived(database, 'transactions', [id]);
    const deleted = await findDeletedEntry(id);
    if (deleted) {
      await reviveEntry(deleted, write);
    } else {
      await transactions().create((t) => {
        t._raw.id = id;
        write(t);
      });
    }
    added = true;
  });
  if (!added) return 'alreadyAdded';
  await forgetTombstone(database, 'transactions', id);
  return 'added';
}

async function findDeletedEntry(id: string): Promise<Transaction | undefined> {
  try {
    const record = await transactions().find(id);
    return record._raw._status === 'deleted' ? record : undefined;
  } catch {
    return undefined;
  }
}

export async function movePersonToBin(id: string): Promise<void> {
  await database.write(async () => {
    const record = await people().find(id);
    await record.update((p) => {
      p.deletedAt = Date.now();
    });
  });
}

export async function restorePerson(id: string): Promise<void> {
  await database.write(async () => {
    const record = await people().find(id);
    await record.update((p) => {
      p.deletedAt = undefined;
    });
  });
}

export async function permanentlyDeletePerson(id: string): Promise<void> {
  await database.write(async () => {
    const record = await people().find(id);
    const entryRecords = await transactions().query(Q.where('person_id', id)).fetch();
    await database.batch(
      record.prepareDestroyPermanently(),
      ...entryRecords.map((r) => r.prepareDestroyPermanently()),
    );
  });
}

export async function purgeExpiredPeople(): Promise<void> {
  await database.write(async () => {
    const binned = await people().query(Q.where('deleted_at', Q.notEq(null))).fetch();
    const expired = binned.filter((r) => r.deletedAt !== undefined && isExpiredInBin(r.deletedAt));
    if (expired.length === 0) return;
    const expiredEntries = await Promise.all(
      expired.map((r) => transactions().query(Q.where('person_id', r.id)).fetch()),
    );
    await database.batch(
      ...expired.map((r) => r.prepareDestroyPermanently()),
      ...expiredEntries.flat().map((r) => r.prepareDestroyPermanently()),
    );
  });
}

export async function fetchAllPeopleRawWithIds(): Promise<RawPersonRecordWithIds[]> {
  const [personRecords, entryRecords] = await Promise.all([
    people().query().fetch(),
    transactions().query().fetch(),
  ]);

  const entriesByPerson = new Map<string, WithId<RawEntryRecord>[]>();
  for (const r of entryRecords) {
    const list = entriesByPerson.get(r.personId) ?? [];
    list.push({
      id: r.id,
      amount: r.amount,
      direction: r.direction,
      note: r.note,
      occurredAt: r.occurredAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    });
    entriesByPerson.set(r.personId, list);
  }

  return personRecords.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    createdAt: r.createdAt.toISOString(),
    deletedAt: r.deletedAt,
    entries: entriesByPerson.get(r.id) ?? [],
  }));
}

export async function fetchAllPeopleRaw(): Promise<RawPersonRecord[]> {
  return (await fetchAllPeopleRawWithIds()).map(({ id: _personId, entries, ...person }) => ({
    ...person,
    entries: entries.map(({ id: _entryId, ...entry }) => entry),
  }));
}

export async function snapshotEntries(): Promise<() => void> {
  const [live, deleted] = await Promise.all([transactions().query().fetch(), findDeletedEntries()]);
  const entries = [...live, ...deleted];
  const raws = entries.map((entry) => ({ ...entry._raw }));
  return () =>
    entries.forEach((entry, i) => {
      Object.assign(entry._raw, raws[i]);
      entry._preparedState = null;
    });
}

const REUSABLE_ENTRY_ID = /^[\w-]{1,200}$/;

interface EntryToRestore {
  id: string;
  personId: string;
  entry: RawEntryRecord;
}

function entriesToRestore(records: RestorablePersonRecord[], personIds: string[]): EntryToRestore[] {
  const used = new Set<string>();
  return records.flatMap((person, i) =>
    person.entries.map((entry) => {
      const reusable = !!entry.id && REUSABLE_ENTRY_ID.test(entry.id) && !used.has(entry.id);
      const id = reusable ? entry.id! : randomId();
      used.add(id);
      return { id, personId: personIds[i], entry };
    }),
  );
}

async function findDeletedEntries(): Promise<Transaction[]> {
  const ids = await database.adapter.getDeletedRecords('transactions');
  return Promise.all(ids.map((id) => transactions().find(id)));
}

// Prepared ops that wipe and recreate all people and entries, people last; run inside a database.write via database.batch.
export async function prepareReplaceAllPeople(records: RestorablePersonRecord[]): Promise<Model[]> {
  const personIds = records.map(() => randomId());
  const newEntries = entriesToRestore(records, personIds);
  const reusedIds = newEntries.filter((e) => e.id === e.entry.id).map((e) => e.id);
  await markRevived(database, 'transactions', reusedIds);
  const reused = new Set(reusedIds);
  const [existingPeople, existingEntries, allDeletedEntries] = await Promise.all([
    people().query().fetch(),
    transactions().query().fetch(),
    findDeletedEntries(),
  ]);
  const deletedEntries = allDeletedEntries.filter((entry) => reused.has(entry.id));
  const allColumns = transactions().schema.columnArray.map((column) => column.name).join(',');
  const newPeople = records.map((input, i) =>
    people().prepareCreate((p) => {
      p._raw.id = personIds[i];
      p.name = input.name;
      p.phone = input.phone;
      p.createdAt = new Date(input.createdAt);
      p.deletedAt = input.deletedAt;
    }),
  );
  deletedEntries.forEach((entry) => {
    entry._raw._status = 'created';
  });
  return [
    ...existingPeople.map((r) => r.prepareDestroyPermanently()),
    ...upsertOps(transactions(), [...existingEntries, ...deletedEntries], newEntries, (t, { personId, entry }) => {
      t.personId = personId;
      t.amount = entry.amount;
      t.direction = entry.direction;
      t.note = entry.note;
      t.occurredAt = new Date(entry.occurredAt);
      t.createdAt = new Date(entry.createdAt);
      t._raw._changed = allColumns;
    }),
    ...newPeople,
  ];
}

export async function replaceAllPeople(records: RawPersonRecord[]): Promise<void> {
  await database.write(async () => {
    await database.batch(await prepareReplaceAllPeople(records));
  });
}
