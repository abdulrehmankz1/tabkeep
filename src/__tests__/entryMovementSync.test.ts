import type { Model } from '@nozbe/watermelondb';

import type * as AccountsRepo from '../db/repositories/accounts';
import type * as PeopleRepo from '../db/repositories/people';
import type Transaction from '../db/models/Transaction';
import type Transfer from '../db/models/Transfer';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { movementFromTransfer, movementSides } from '../lib/entryMovement';
import type * as SyncRunner from '../lib/sync/syncRunner';
import type * as Tombstones from '../lib/sync/tombstones';
import { CORE_TABLES, FINANCE_TABLES } from '../lib/sync/tombstones';
import { FakeServer } from '../testUtils/fakeSyncServer';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({
    schema: sch,
    migrations: mig,
    useWebWorker: false,
    useIncrementalIndexedDB: false,
  });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});

jest.setTimeout(30000);

const WHEN = new Date(2026, 5, 1, 9);

function createDevice(server: FakeServer) {
  let loaded!: typeof AccountsRepo &
    typeof PeopleRepo &
    Pick<typeof Tombstones, 'recordTombstone'> &
    Pick<typeof SyncRunner, 'runSync' | 'countPendingChanges'> & {
      database: typeof import('../db/index').database;
    };
  jest.isolateModules(() => {
    loaded = {
      ...require('../db/repositories/accounts'),
      ...require('../db/repositories/people'),
      ...require('../lib/sync/syncRunner'),
      ...require('../lib/sync/tombstones'),
      database: require('../db/index').database,
    };
  });
  loaded.database.withChangesForTables([...CORE_TABLES, ...FINANCE_TABLES]).subscribe((changes) => {
    for (const { record, type } of changes ?? [])
      if (type === 'destroyed')
        loaded.recordTombstone(loaded.database, record.table as Tombstones.SyncedTable, record.id);
  });
  const all = <M extends Model>(table: string) => loaded.database.get<M>(table).query().fetch();
  const fields = (e: Transaction) => ({
    amount: e.amount,
    direction: e.direction,
    note: e.note,
    occurredAt: e.occurredAt.getTime(),
  });
  return {
    ...loaded,
    sync: () => loaded.runSync(loaded.database, server as unknown as SyncRunner.SyncClient),
    pending: () => loaded.countPendingChanges(loaded.database),
    entries: () => all<Transaction>('transactions'),
    movements: () => loaded.fetchAllTransfers(),
    async accountOf(entryId: string) {
      const row = (await loaded.fetchAllTransfers()).find((t) => t.id === entryId);
      return row && movementFromTransfer(row)?.accountId;
    },
    async edit(personId: string, id: string, patch: Partial<PeopleRepo.EntryPatch>) {
      const entry = (await all<Transaction>('transactions')).find((e) => e.id === id);
      if (entry) await loaded.updateEntryRecord(personId, id, { ...fields(entry), ...patch });
    },
    async undoable(personId: string, id: string) {
      const entry = (await all<Transaction>('transactions')).find((e) => e.id === id)!;
      const copy = { id, ...fields(entry) };
      return () => loaded.restoreEntryRecord(personId, copy);
    },
  };
}
type Device = ReturnType<typeof createDevice>;

async function syncRounds(...devices: Device[]) {
  for (let round = 0; round < 3; round++) for (const d of devices) await d.sync();
}

async function expectAgreement(device: Device) {
  const entries = new Map((await device.entries()).map((e) => [e.id, e]));
  for (const row of (await device.database.get<Transfer>('transfers').query().fetch()).filter(
    (t) => t.deletedAt === undefined,
  )) {
    const entry = entries.get(row.id)!;
    expect(entry).toBeDefined();
    const accountId = movementFromTransfer(row)!.accountId;
    expect({
      fromAccountId: row.fromAccountId,
      toAccountId: row.toAccountId,
      amount: row.amount,
      note: row.note,
      occurredAt: row.occurredAt,
    }).toEqual({
      ...movementSides(entry.direction, accountId, entry.personId),
      amount: entry.amount,
      note: entry.note,
      occurredAt: entry.occurredAt.getTime(),
    });
  }
}

const snapshot = async (device: Device) =>
  (await device.movements())
    .map(({ id, fromAccountId, toAccountId, amount, note }) => ({
      id,
      fromAccountId,
      toAccountId,
      amount,
      note,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

function sequence(seed: number) {
  let state = seed * 7919 + 13;
  return (limit: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * limit);
  };
}

describe.each([0, 5000])('entry movement sync with a cursor overlap of %i', (overlap) => {
  async function setup({ finance = true, synced = true, direction = 'gave' as const } = {}) {
    const server = new FakeServer(overlap, finance);
    const a = createDevice(server);
    await a.ensureDefaultAccount(1);
    const bank = (await a.createAccount({ name: 'Bank', kind: 'bank' })).id;
    const person = (await a.createPerson('Areesh')).id;
    const entry = await a.createEntry(person, {
      amount: 50000,
      direction,
      note: 'loan',
      occurredAt: WHEN,
      accountId: PRIMARY_ACCOUNT_ID,
    });
    if (synced) {
      await a.sync();
      await a.sync();
    }
    return { server, a, bank, person, id: entry.id };
  }

  async function withSecond(server: FakeServer) {
    const b = createDevice(server);
    await b.sync();
    await b.sync();
    return b;
  }

  async function expectSettled(server: FakeServer, devices: Device[]) {
    const expected = await snapshot(devices[0]);
    for (const d of devices) {
      await expectAgreement(d);
      expect(await snapshot(d)).toEqual(expected);
      expect(await d.pending()).toBe(0);
    }
    expect(
      server
        .live('transfers')
        .filter((t) => !t.deleted_at)
        .map((t) => t.id)
        .sort(),
    ).toEqual(expected.map((t) => t.id).sort());
    return expected;
  }

  it('carries the account to another device', async () => {
    const { server, a, id } = await setup();
    const b = await withSecond(server);
    expect(await b.accountOf(id)).toBe(PRIMARY_ACCOUNT_ID);
    expect(await expectSettled(server, [a, b])).toHaveLength(1);
  });

  it('keeps an undo made before any sync in place', async () => {
    const { server, a, person, id } = await setup();
    const undo = await a.undoable(person, id);
    await a.deleteEntryRecord(person, id);
    expect(await a.movements()).toEqual([]);
    await undo();
    await syncRounds(a);
    expect(await a.accountOf(id)).toBe(PRIMARY_ACCOUNT_ID);
    await expectSettled(server, [a]);
  });

  it.each(['after the sync', 'during the push', 'after a push with a lost reply'])(
    'restores an entry and its account %s',
    async (moment) => {
      const { server, a, person, id } = await setup();
      const b = await withSecond(server);
      const undo = await a.undoable(person, id);
      await a.deleteEntryRecord(person, id);
      if (moment !== 'after the sync')
        server.duringPush = async (changes) => {
          if (!changes.transactions?.deleted.includes(id)) return;
          server.duringPush = undefined;
          if (moment === 'during the push') await undo();
          else throw new Error('Network request failed');
        };
      await a.sync().catch(() => {});
      expect(server.duringPush).toBeUndefined();
      if (moment !== 'during the push') await undo();
      expect(await undo()).toBe(false);
      await syncRounds(a, b);
      const settled = await expectSettled(server, [a, b]);
      expect(settled).toEqual([
        expect.objectContaining({ fromAccountId: PRIMARY_ACCOUNT_ID, amount: 50000 }),
      ]);
      expect(settled[0].id).toBe(id);
      for (const d of [a, b]) expect((await d.entries()).map((e) => e.id)).toEqual([id]);
    },
  );

  it('restores an entry while its deletion is being collected for the push', async () => {
    const { server, a, person, id } = await setup();
    const undo = await a.undoable(person, id);
    await a.deleteEntryRecord(person, id);
    const read = a.database.read.bind(a.database);
    let undone: Promise<boolean> | undefined;
    jest.spyOn(a.database, 'read').mockImplementation((work, name) => {
      const result = read(work, name);
      undone ??= undo();
      return result;
    });
    await a.sync();
    expect(await undone).toBe(true);
    await syncRounds(a);
    expect(await expectSettled(server, [a])).toEqual([
      expect.objectContaining({ fromAccountId: PRIMARY_ACCOUNT_ID, amount: 50000 }),
    ]);
  });

  it('removes both when an entry is deleted during the push that creates it', async () => {
    const { server, a, person, id } = await setup({ synced: false });
    server.duringPush = async (changes) => {
      if (!changes.transfers) return;
      server.duringPush = undefined;
      await a.deleteEntryRecord(person, id);
    };
    await syncRounds(a);
    expect(server.live('transactions')).toEqual([]);
    expect(await expectSettled(server, [a])).toEqual([]);
  });

  it('survives clearing and choosing the account again between syncs and during a push', async () => {
    const { server, a, bank, person, id } = await setup();
    const b = await withSecond(server);
    await a.edit(person, id, { accountId: null });
    server.duringPush = async (changes) => {
      if (!changes.transfers) return;
      server.duringPush = undefined;
      await a.edit(person, id, { accountId: bank });
    };
    await a.sync();
    expect(server.duringPush).toBeUndefined();
    await syncRounds(a, b);
    expect(await b.accountOf(id)).toBe(bank);
    await a.edit(person, id, { accountId: null });
    await syncRounds(a, b);
    expect(await b.accountOf(id)).toBeUndefined();
    await b.edit(person, id, { accountId: PRIMARY_ACCOUNT_ID });
    await syncRounds(a, b);
    expect(await a.accountOf(id)).toBe(PRIMARY_ACCOUNT_ID);
    await expectSettled(server, [a, b]);
  });

  it.each(['direction first', 'account first'])(
    'merges a direction change with an account change, %s',
    async (order) => {
      const { server, a, bank, person, id } = await setup();
      const b = await withSecond(server);
      await a.edit(person, id, { direction: 'received' });
      await b.edit(person, id, { accountId: bank });
      await syncRounds(...(order === 'direction first' ? [a, b] : [b, a]));
      const [movement] = await expectSettled(server, [a, b]);
      expect(movementFromTransfer(movement)).toEqual({
        entryId: id,
        accountId: order === 'direction first' ? bank : PRIMARY_ACCOUNT_ID,
        personId: person,
      });
      expect((await a.entries())[0].direction).toBe('received');
    },
  );

  it('repairs a movement after another app version edits only the entry', async () => {
    const { server, a, id } = await setup();
    const row = server.live('transactions').find((r) => r.id === id)!;
    server.clock += 10000;
    Object.assign(row, { amount: 900, direction: 'received', _upd: ++server.clock });
    await syncRounds(a);
    const [movement] = await expectSettled(server, [a]);
    expect(movement).toMatchObject({ toAccountId: PRIMARY_ACCOUNT_ID, amount: 900 });
  });

  it('clears a movement when another app version sets its entry to zero', async () => {
    const { server, a, id } = await setup();
    const row = server.live('transactions').find((r) => r.id === id)!;
    server.clock += 10000;
    Object.assign(row, { amount: 0, _upd: ++server.clock });
    await syncRounds(a);
    expect(await expectSettled(server, [a])).toEqual([]);
    expect(server.live('transfers').every((t) => Number(t.amount) > 0)).toBe(true);
  });

  it('keeps an account chosen again after another app version destroyed the movement', async () => {
    const { server, a, bank, person, id } = await setup();
    server.clock += 10000;
    server.tables.get('transfers')!.get(id)!._del = ++server.clock;
    await a.sync();
    expect(await a.entries()).toHaveLength(1);
    expect(await a.accountOf(id)).toBeUndefined();
    await a.edit(person, id, { accountId: bank });
    await syncRounds(a);
    expect(await a.accountOf(id)).toBe(bank);
    await expectSettled(server, [a]);
  });

  it('drops a movement whose entry was deleted elsewhere while its account changed', async () => {
    const { server, a, bank, person, id } = await setup();
    const b = await withSecond(server);
    await b.edit(person, id, { accountId: bank });
    await a.deleteEntryRecord(person, id);
    server.duringPush = async (changes) => {
      if (!changes.transfers) return;
      server.duringPush = undefined;
      await a.sync();
    };
    await syncRounds(b, a);
    expect(await expectSettled(server, [a, b])).toEqual([]);
  });

  it('keeps a movement that arrives one sync before its entry', async () => {
    const { server, a, bank, person } = await setup();
    const b = await withSecond(server);
    const { id } = await b.createEntry(person, {
      amount: 300,
      direction: 'received',
      occurredAt: WHEN,
      accountId: bank,
    });
    const rpc = server.rpc.bind(server);
    const spy = jest.spyOn(server, 'rpc').mockImplementation(async (name, args) => {
      if (name === 'pull_finance_changes') {
        spy.mockRestore();
        await b.sync();
      }
      return rpc(name, args);
    });
    await a.sync();
    expect((await a.entries()).some((e) => e.id === id)).toBe(false);
    expect(await a.accountOf(id)).toBe(bank);
    await syncRounds(a, b);
    expect(await expectSettled(server, [a, b])).toHaveLength(2);
    expect(await a.accountOf(id)).toBe(bank);
  });

  it('keeps the movements of a permanently deleted person on every device', async () => {
    const { server, a, person, id } = await setup();
    const b = await withSecond(server);
    await a.permanentlyDeletePerson(person);
    await syncRounds(a, b);
    for (const d of [a, b]) {
      expect(await d.entries()).toEqual([]);
      expect(await d.accountOf(id)).toBe(PRIMARY_ACCOUNT_ID);
      expect(await d.pending()).toBe(0);
    }
    expect(server.live('transfers')).toHaveLength(1);
  });

  it('keeps movements and entries when the server has no finance tables', async () => {
    const { server, a, bank, person, id } = await setup({ finance: false });
    const b = await withSecond(server);
    expect(await b.accountOf(id)).toBeUndefined();
    await b.edit(person, id, { amount: 700, direction: 'received' });
    await syncRounds(b, a);
    expect(await a.movements()).toEqual([
      expect.objectContaining({ id, toAccountId: PRIMARY_ACCOUNT_ID, amount: 700 }),
    ]);
    await expectAgreement(a);
    await a.edit(person, id, { accountId: bank });
    await syncRounds(a, b);
    expect(await b.entries()).toHaveLength(1);
    expect(await a.accountOf(id)).toBe(bank);

    const undo = await a.undoable(person, id);
    await a.deleteEntryRecord(person, id);
    await a.sync();
    await undo();
    await syncRounds(a, b);
    expect((await a.movements()).map((m) => movementFromTransfer(m)?.accountId)).toEqual([bank]);
    await expectAgreement(a);
    const [entry] = await b.entries();
    await b.deleteEntryRecord(person, entry.id);
    await syncRounds(b, a);
    expect(await a.entries()).toEqual([]);
    expect(await a.movements()).toEqual([]);
  });

  it('leaves ordinary transfers alone', async () => {
    const { server, a, bank } = await setup();
    const transfer = await a.createTransfer({
      fromAccountId: PRIMARY_ACCOUNT_ID,
      toAccountId: bank,
      amount: 300,
      occurredAt: WHEN,
    });
    const b = await withSecond(server);
    await syncRounds(a, b);
    await b.moveTransferToBin(transfer.id, 5);
    await syncRounds(b, a);
    expect((await a.movements()).find((t) => t.id === transfer.id)?.deletedAt).toBe(5);
    await a.restoreTransfer(transfer.id);
    await a.permanentlyDeleteTransfer(transfer.id);
    await syncRounds(a, b);
    expect((await b.movements()).some((t) => t.id === transfer.id)).toBe(false);
  });

  it.each(Array.from({ length: 12 }, (_, i) => i + 1))(
    'settles two devices on agreeing entries and movements, sequence %i',
    async (seed) => {
      const { server, a, bank, person } = await setup();
      const b = await withSecond(server);
      const next = sequence(seed);
      const act = async (device: Device, step: number) => {
        const entries = await device.entries();
        const id = entries.length ? entries[next(entries.length)].id : undefined;
        const edit = (patch: Partial<PeopleRepo.EntryPatch>) =>
          id ? device.edit(person, id, patch) : Promise.resolve();
        const actions = [
          () => edit({ amount: step * 100, note: `note ${step}` }),
          () => edit({ direction: step % 2 ? 'gave' : 'received' }),
          () => edit({ accountId: bank }),
          () => edit({ accountId: PRIMARY_ACCOUNT_ID }),
          () => edit({ accountId: null }),
          async () => {
            if (!id) return;
            const undo = await device.undoable(person, id);
            await device.deleteEntryRecord(person, id);
            if (next(2)) await device.sync();
            if (next(3)) await undo();
          },
          () => device.sync(),
        ];
        await actions[next(actions.length)]();
      };
      for (let step = 1; step <= 18; step++) {
        const device = [a, b][next(2)];
        if (next(3) === 0) {
          server.duringPush = async () => {
            server.duringPush = undefined;
            await act([a, b][next(2)], step + 100).catch((error) => {
              if (!/Concurrent|already deleted/.test(String(error))) throw error;
            });
          };
          await device.sync();
          server.duringPush = undefined;
        } else await act(device, step);
      }
      await syncRounds(a, b);
      await syncRounds(a, b);
      await expectSettled(server, [a, b]);
      const ids = async (d: Device) => (await d.entries()).map((e) => e.id).sort();
      expect(await ids(a)).toEqual(await ids(b));
    },
  );
});
