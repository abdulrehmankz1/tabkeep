jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});
jest.mock('../lib/supabase', () => ({ isLocalAuth: false, supabase: {}, auth: {} }));
jest.mock('../lib/sync/connectivity', () => ({ isOnline: async () => true }));
let mockPicked = '';
jest.mock('expo-file-system', () => ({
  File: class {
    static pickFileAsync: () => Promise<unknown> = async () => ({ canceled: false, result: { text: async () => mockPicked } });
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import { incomingEntryId } from '../db/repositories/people';
import { createBackupPayload, importBackup } from '../lib/backup';
import { isValidBackupPayload } from '../lib/backupPayload';
import { __setSyncClientForTests, startSync, stopSync, syncNow } from '../lib/sync/syncEngine';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';

const REQUEST = '11111111-2222-4333-8444-555555555555';
const OVERLAP_MS = 5000;
const figures = { amount: 50_000, direction: 'received' as const, note: 'Food', occurredAt: 1_700_000_000_000 };

type Row = Record<string, any>;

class OverlapServer {
  rows: Record<string, Map<string, Row>> = { expenses: new Map(), people: new Map(), transactions: new Map() };
  clock = 1_000_000;
  onPush: (() => Promise<void>) | null = null;
  loseNextPushReply = false;

  async rpc(name: string, args: any) {
    if (name === 'pull_changes') return { data: this.pull(args.last_pulled_at), error: null };
    if (name === 'push_changes') {
      this.push(args.changes);
      const during = this.onPush;
      this.onPush = null;
      await during?.();
      if (this.loseNextPushReply) {
        this.loseNextPushReply = false;
        return { data: null, error: { message: 'Network request failed' } };
      }
      return { data: null, error: null };
    }
    return { data: null, error: { code: 'PGRST202', message: 'missing' } };
  }

  private pull(last: number | null) {
    const cutoff = (last ?? 0) - OVERLAP_MS;
    const changes: Row = {};
    for (const [table, rows] of Object.entries(this.rows)) {
      const all = [...rows.values()];
      const strip = ({ _ins, _upd, _del, ...row }: Row) => row;
      changes[table] = {
        created: all.filter((r) => !r._del && (!last || r._ins > cutoff)).map(strip),
        updated: all.filter((r) => !r._del && last && r._ins <= cutoff && r._upd > cutoff).map(strip),
        deleted: last ? all.filter((r) => r._del > cutoff).map((r) => r.id) : [],
      };
    }
    return { changes, timestamp: ++this.clock };
  }

  private push(changes: Row) {
    for (const [table, rows] of Object.entries(this.rows)) {
      const c = changes[table];
      for (const row of [...c.created, ...c.updated]) {
        const now = ++this.clock;
        rows.set(row.id, { _ins: now, ...rows.get(row.id), ...row, _upd: now, _del: 0 });
      }
      for (const id of c.deleted) {
        if (rows.has(id)) rows.get(id)!._del ||= ++this.clock;
        if (table !== 'people') continue;
        for (const row of this.rows.transactions.values()) if (row.person_id === id) row._del ||= ++this.clock;
      }
    }
  }

  live = () => [...this.rows.transactions.values()].filter((r) => !r._del);
}

let server: OverlapServer;
const store = () => usePeopleStore.getState();
const ledger = async () => {
  await store().hydrate();
  return store().people.flatMap((p) => p.entries.map((e) => `${p.name}:${e.direction}:${e.amount}:${e.id}`));
};

beforeEach(async () => {
  stopSync();
  await database.write(() => database.unsafeResetDatabase());
  server = new OverlapServer();
  __setSyncClientForTests(server as any);
  startSync();
  await syncNow();
});
afterEach(() => {
  stopSync();
  __setSyncClientForTests(null);
});

describe('adding a deleted request entry again', () => {
  const id = incomingEntryId(REQUEST);

  it.each([0, 1, 2])('keeps it with %i extra syncs before the re-add', async (extraSyncs) => {
    const wrong = await store().addPerson('Wrong');
    const zain = await store().addPerson('Zain');
    await store().acceptIncomingEntry(wrong, REQUEST, figures);
    await syncNow();
    await store().deleteEntry(wrong, id);
    await syncNow();
    for (let i = 0; i < extraSyncs; i++) await syncNow();
    expect(await store().acceptIncomingEntry(zain, REQUEST, figures)).toBe('added');
    await syncNow();
    await syncNow();
    expect(await ledger()).toEqual([`Zain:received:50000:${id}`]);
    expect(server.live()).toMatchObject([{ id, person_id: zain }]);
  });

  it('keeps it when the deletion was never synced, under the new person', async () => {
    const wrong = await store().addPerson('Wrong');
    const zain = await store().addPerson('Zain');
    await store().acceptIncomingEntry(wrong, REQUEST, figures);
    await syncNow();
    await store().deleteEntry(wrong, id);
    await store().acceptIncomingEntry(zain, REQUEST, figures);
    await syncNow();
    await syncNow();
    expect(await ledger()).toEqual([`Zain:received:50000:${id}`]);
    expect(server.live()).toMatchObject([{ id, person_id: zain }]);
  });
});

describe('undoing an entry deletion', () => {
  async function deletedEntry() {
    const person = await store().addPerson('Areesh');
    await store().addEntry(person, { amount: 700, direction: 'gave', note: 'Tea', occurredAt: new Date(figures.occurredAt) });
    await syncNow();
    const entry = store().people[0].entries[0];
    await store().deleteEntry(person, entry.id);
    return { person, entry, undo: () => store().restoreEntry(person, entry) };
  }

  async function expectRestored(id: string) {
    await syncNow();
    await syncNow();
    expect(await ledger()).toEqual([`Areesh:gave:700:${id}`]);
    expect(server.live().map((r) => r.id)).toEqual([id]);
  }

  it('brings back the same entry after the deletion was synced', async () => {
    const { entry, undo } = await deletedEntry();
    await syncNow();
    await undo();
    await expectRestored(entry.id);
  });

  it('brings back the same entry while the deletion is being pushed', async () => {
    const { entry, undo } = await deletedEntry();
    server.onPush = undo;
    await syncNow();
    await expectRestored(entry.id);
  });

  it('brings back the same entry when the reply to the pushed deletion was lost', async () => {
    const { entry, undo } = await deletedEntry();
    server.loseNextPushReply = true;
    await syncNow();
    await undo();
    await expectRestored(entry.id);
  });

  it('still applies a deletion made on another device to an edited entry', async () => {
    const person = await store().addPerson('Areesh');
    await store().addEntry(person, { amount: 700, direction: 'gave', occurredAt: new Date(figures.occurredAt) });
    await syncNow();
    const [entry] = store().people[0].entries;
    server.rows.transactions.get(entry.id)!._del = ++server.clock;
    await store().updateEntry(person, entry.id, { amount: 800, direction: 'gave', occurredAt: entry.occurredAt });
    await syncNow();
    expect(await ledger()).toEqual([]);
  });
});

describe('a deletion on another device after the reply to a push was lost', () => {
  const deleteElsewhere = (table: string, id: string) => {
    server.rows[table].get(id)!._del = ++server.clock;
  };

  it('removes a new entry on both devices', async () => {
    const person = await store().addPerson('Areesh');
    await syncNow();
    await store().addEntry(person, { amount: 700, direction: 'gave', occurredAt: new Date(figures.occurredAt) });
    server.loseNextPushReply = true;
    await syncNow();
    deleteElsewhere('transactions', store().people[0].entries[0].id);
    await syncNow();
    await syncNow();
    expect(await ledger()).toEqual([]);
    expect(server.live()).toEqual([]);
  });

  it('removes a new person on both devices', async () => {
    const person = await store().addPerson('Areesh');
    server.loseNextPushReply = true;
    await syncNow();
    deleteElsewhere('people', person);
    await syncNow();
    await syncNow();
    await store().hydrate();
    expect(store().people).toEqual([]);
    expect(server.rows.people.get(person)!._del).toBeGreaterThan(0);
  });

  it('removes a new expense on both devices', async () => {
    await useExpensesStore.getState().addExpense({ amount: 900, category: 'food', note: '', source: 'manual', occurredAt: new Date(figures.occurredAt) });
    server.loseNextPushReply = true;
    await syncNow();
    const [row] = [...server.rows.expenses.values()];
    expect(row).toMatchObject({ amount: 900, _del: 0 });
    deleteElsewhere('expenses', row.id);
    await syncNow();
    await syncNow();
    await useExpensesStore.getState().hydrate();
    expect(useExpensesStore.getState().expenses).toEqual([]);
    expect(server.rows.expenses.get(row.id)!._del).toBeGreaterThan(0);
  });

  it('removes an undone entry once its push has succeeded', async () => {
    const person = await store().addPerson('Areesh');
    await store().addEntry(person, { amount: 700, direction: 'gave', occurredAt: new Date(figures.occurredAt) });
    await syncNow();
    const [entry] = store().people[0].entries;
    await store().deleteEntry(person, entry.id);
    await syncNow();
    await store().restoreEntry(person, entry);
    await syncNow();
    await store().updateEntry(person, entry.id, { amount: 800, direction: 'gave', occurredAt: entry.occurredAt });
    deleteElsewhere('transactions', entry.id);
    await syncNow();
    expect(await ledger()).toEqual([]);
    expect(server.live()).toEqual([]);
  });
});

describe('restoring a backup', () => {
  const id = incomingEntryId(REQUEST);

  async function backedUp() {
    const zain = await store().addPerson('Zain');
    await store().acceptIncomingEntry(zain, REQUEST, figures);
    await syncNow();
    mockPicked = JSON.stringify(await createBackupPayload());
    return zain;
  }

  async function expectOnlyBackedUpEntry() {
    for (let i = 0; i < 3; i++) await syncNow();
    expect(await ledger()).toEqual([`Zain:received:50000:${id}`]);
    expect(server.live()).toMatchObject([{ id, amount: 50000, person_id: store().people[0].id }]);
  }

  it('keeps the same entry through later syncs', async () => {
    await backedUp();
    await importBackup();
    await expectOnlyBackedUpEntry();
  });

  it.each([
    ['not synced', async () => {}],
    ['synced', () => syncNow()],
  ])('brings back an entry whose deletion was %s', async (_case, sync) => {
    const zain = await backedUp();
    await store().deleteEntry(zain, id);
    await sync();
    await importBackup();
    await expectOnlyBackedUpEntry();
  });

  it.each([
    ['not synced', async () => {}],
    ['synced', () => syncNow()],
  ])('brings back an entry whose person was permanently deleted, %s', async (_case, sync) => {
    await store().permanentlyDelete(await backedUp());
    await sync();
    await importBackup();
    await expectOnlyBackedUpEntry();
  });

  it('wins over an edit and a deletion made on another device that were not pulled yet', async () => {
    await backedUp();
    Object.assign(server.rows.transactions.get(id)!, { amount: 1, _upd: ++server.clock });
    await importBackup();
    await expectOnlyBackedUpEntry();
    server.rows.transactions.get(id)!._del = ++server.clock;
    await importBackup();
    await expectOnlyBackedUpEntry();
  });

  it('keeps the same entry when the reply to the push after the restore is lost', async () => {
    await backedUp();
    await importBackup();
    server.loseNextPushReply = true;
    await syncNow();
    await expectOnlyBackedUpEntry();
  });

  it('reaches another device as a change to the same entry, not a deletion', async () => {
    await backedUp();
    server.clock += 2 * OVERLAP_MS;
    const otherDeviceCursor = server.clock;
    server.clock += 2 * OVERLAP_MS;
    await importBackup();
    await expectOnlyBackedUpEntry();
    const { data } = (await server.rpc('pull_changes', { last_pulled_at: otherDeviceCursor })) as Row;
    expect(data.changes.transactions.deleted).toEqual([]);
    expect(data.changes.transactions.updated).toMatchObject([{ id, amount: 50000, person_id: store().people[0].id }]);
    expect(data.changes.people.created).toMatchObject([{ id: store().people[0].id, name: 'Zain' }]);
  });

  it('removes entries added after the backup from both sides', async () => {
    const zain = await backedUp();
    await store().addEntry(zain, { amount: 9, direction: 'gave', occurredAt: new Date(figures.occurredAt) });
    await syncNow();
    await importBackup();
    await expectOnlyBackedUpEntry();
  });

  it('gives missing and repeated ids a new one', async () => {
    await backedUp();
    const data = JSON.parse(mockPicked);
    const [entry] = data.people[0].entries;
    const { id: _id, ...old } = entry;
    data.people[0].entries = [entry, entry, old];
    mockPicked = JSON.stringify(data);
    expect(isValidBackupPayload(data)).toBe(true);
    await importBackup();
    await syncNow();
    await syncNow();
    const ids = store().people[0].entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toContain(id);
    expect(server.live()).toHaveLength(3);
    expect(isValidBackupPayload({ ...data, people: [{ ...data.people[0], entries: [{ ...old, id: 5 }] }] })).toBe(false);
  });

  it('leaves the ledger as it was when saving fails', async () => {
    await backedUp();
    const before = await ledger();
    const batch = jest.spyOn(database, 'batch').mockRejectedValueOnce(new Error('disk full'));
    await expect(importBackup()).rejects.toThrow('disk full');
    batch.mockRestore();
    expect(await ledger()).toEqual(before);
    await store().updateEntry(store().people[0].id, id, { ...figures, amount: 3 });
    expect(await ledger()).toEqual([`Zain:received:3:${id}`]);
  });

  it('can still undo a deletion after saving fails', async () => {
    const zain = await backedUp();
    const [entry] = store().people[0].entries;
    await store().deleteEntry(zain, id);
    const batch = jest.spyOn(database, 'batch').mockRejectedValueOnce(new Error('disk full'));
    await expect(importBackup()).rejects.toThrow('disk full');
    batch.mockRestore();
    expect(await ledger()).toEqual([]);
    await store().restoreEntry(zain, entry);
    await expectOnlyBackedUpEntry();
  });
});

describe('sync cut off or overtaken', () => {
  const id = incomingEntryId(REQUEST);

  async function syncedEntry() {
    const zain = await store().addPerson('Zain');
    await store().acceptIncomingEntry(zain, REQUEST, figures);
    await syncNow();
    return zain;
  }

  it('does not send on a deletion it only received when the entry comes back later', async () => {
    await syncedEntry();
    const row = server.rows.transactions.get(id)!;
    row._del = ++server.clock;
    await store().addPerson('Bilal');
    server.loseNextPushReply = true;
    await syncNow();
    expect(await ledger()).toEqual([]);
    Object.assign(row, { _del: 0, _upd: ++server.clock });
    for (let i = 0; i < 3; i++) await syncNow();
    expect(await ledger()).toEqual([`Zain:received:50000:${id}`]);
    expect(server.live()).toHaveLength(1);
  });

  it('keeps every entry when a backup is restored during an upload', async () => {
    const zain = await syncedEntry();
    await store().updateEntry(zain, id, { ...figures, amount: 60_000 });
    mockPicked = JSON.stringify(await createBackupPayload());
    server.onPush = async () => {
      await importBackup();
    };
    await syncNow();
    expect(server.onPush).toBeNull();
    for (let i = 0; i < 3; i++) await syncNow();
    expect(await ledger()).toEqual([`Zain:received:60000:${id}`]);
    expect(server.live()).toMatchObject([{ id, person_id: store().people[0].id }]);
  });

  it('still receives edits from another phone when the sync after a restore was cut off', async () => {
    const zain = await syncedEntry();
    mockPicked = JSON.stringify(await createBackupPayload());
    await store().permanentlyDelete(zain);
    await importBackup();
    const rpc = server.rpc.bind(server);
    let pushes = 0;
    const spy = jest.spyOn(server, 'rpc').mockImplementation(async (name, args) => {
      if (name === 'push_changes' && ++pushes === 2) throw new Error('Network request failed');
      return rpc(name, args);
    });
    await syncNow();
    expect(pushes).toBe(2);
    spy.mockRestore();
    Object.assign(server.rows.transactions.get(id)!, {
      amount: 77_000,
      _upd: ++server.clock,
      _del: 0,
    });
    server.clock += 10_000;
    for (let i = 0; i < 3; i++) await syncNow();
    expect(await ledger()).toEqual([`Zain:received:77000:${id}`]);
  });
});
