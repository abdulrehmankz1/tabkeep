import type * as AccountsRepo from '../db/repositories/accounts';
import type * as PeopleRepo from '../db/repositories/people';
import type Transaction from '../db/models/Transaction';
import { accountBalances } from '../lib/accountBalance';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { movementFromTransfer } from '../lib/entryMovement';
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

const CASH = PRIMARY_ACCOUNT_ID;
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
  const entries = () => loaded.database.get<Transaction>('transactions').query().fetch();
  return {
    ...loaded,
    entries,
    sync: () => loaded.runSync(loaded.database, server as unknown as SyncRunner.SyncClient),
    pending: () => loaded.countPendingChanges(loaded.database),
    async accountOf(id: string) {
      const row = (await loaded.fetchAllTransfers()).find((t) => t.id === id);
      return row && movementFromTransfer(row)?.accountId;
    },
    async balances(...ids: string[]) {
      const totals = accountBalances({
        accounts: await loaded.fetchAllAccounts(),
        transfers: await loaded.fetchAllTransfers(),
        incomes: [],
        expenses: [],
        links: [],
        goals: [],
        goalEntries: [],
      });
      return ids.map((id) => totals.get(id));
    },
    async edit(personId: string, id: string, patch: Partial<PeopleRepo.EntryPatch>) {
      const e = (await entries()).find((x) => x.id === id)!;
      const { amount, direction, note } = e;
      const occurredAt = e.occurredAt.getTime();
      await loaded.updateEntryRecord(personId, id, { amount, direction, note, occurredAt, ...patch });
    },
  };
}
type Device = ReturnType<typeof createDevice>;

async function syncRounds(...devices: Device[]) {
  for (let round = 0; round < 3; round++) for (const d of devices) await d.sync();
}

describe.each([0, 5000])('accounts of entries on two devices, overlap %i', (overlap) => {
  async function setup({ accountId = CASH as string | null, finance = true } = {}) {
    const server = new FakeServer(overlap, finance);
    const a = createDevice(server);
    await a.ensureDefaultAccount(1);
    const bank = (await a.createAccount({ name: 'Bank', kind: 'bank' })).id;
    const person = (await a.createPerson('Areesh')).id;
    const { id } = await a.createEntry(person, {
      amount: 50_000,
      direction: 'gave',
      occurredAt: WHEN,
      accountId,
    });
    await syncRounds(a);
    const b = createDevice(server);
    await syncRounds(b, a);
    return { server, a, b, bank, person, id };
  }

  async function expectSame(a: Device, b: Device, bank: string, expected: number[]) {
    for (const d of [a, b]) {
      expect(await d.balances(CASH, bank)).toEqual(expected);
      expect(await d.pending()).toBe(0);
    }
  }

  it.each(['gives', 'receives'])('shows the same balances everywhere when it %s', async (kind) => {
    const { a, b, bank, person } = await setup();
    await b.createEntry(person, {
      amount: 20_000,
      direction: kind === 'gives' ? 'gave' : 'received',
      occurredAt: WHEN,
      accountId: bank,
    });
    await syncRounds(b, a);
    await expectSame(a, b, bank, [-50_000, kind === 'gives' ? -20_000 : 20_000]);
  });

  it('agrees when both devices pick an account for the same old entry', async () => {
    const { a, b, bank, person, id } = await setup({ accountId: null });
    await a.edit(person, id, { accountId: CASH });
    await b.edit(person, id, { accountId: bank, amount: 700 });
    await syncRounds(a, b);
    const chosen = await a.accountOf(id);
    expect([CASH, bank]).toContain(chosen);
    const [entry] = await a.entries();
    expect((await b.entries())[0].amount).toBe(entry.amount);
    await expectSame(
      a,
      b,
      bank,
      chosen === CASH ? [-entry.amount, 0] : [0, -entry.amount],
    );
  });

  it('keeps balances when one device deletes the person while the other edits the entry', async () => {
    const { a, b, bank, person, id } = await setup();
    await b.edit(person, id, { amount: 700 });
    await a.permanentlyDeletePerson(person);
    await syncRounds(a, b);
    const [cash] = await a.balances(CASH);
    expect([-50_000, -700]).toContain(cash);
    await expectSame(a, b, bank, [cash!, 0]);
  });

  it('keeps balances when the person is binned and restored elsewhere', async () => {
    const { a, b, bank, person, id } = await setup();
    await a.movePersonToBin(person);
    await syncRounds(a, b);
    await expectSame(a, b, bank, [-50_000, 0]);
    await b.restorePerson(person);
    await syncRounds(b, a);
    await a.edit(person, id, { accountId: bank });
    await syncRounds(a, b);
    await expectSame(a, b, bank, [0, -50_000]);
  });

  it.each(['edit', 'delete'])('recovers when the account half of an %s fails to send', async (what) => {
    const { server, a, b, bank, person, id } = await setup();
    if (what === 'edit') await a.edit(person, id, { amount: 900, accountId: bank });
    else await a.deleteEntryRecord(person, id);
    const rpc = server.rpc.bind(server);
    const spy = jest.spyOn(server, 'rpc').mockImplementation(async (name, args) => {
      if (name === 'push_finance_changes') throw new Error('Network request failed');
      return rpc(name, args);
    });
    await expect(a.sync()).rejects.toThrow('Network');
    spy.mockRestore();
    await syncRounds(b, a);
    await syncRounds(b, a);
    if (what === 'delete') await expectSame(a, b, bank, [0, 0]);
    else {
      const chosen = await a.accountOf(id);
      await expectSame(a, b, bank, chosen === bank ? [0, -900] : [-900, 0]);
    }
    expect(await a.entries()).toHaveLength(what === 'edit' ? 1 : 0);
  });

  it('sends the accounts once the server gains finance tables', async () => {
    const { server, a, b, bank, id } = await setup({ finance: false });
    expect(await b.accountOf(id)).toBeUndefined();
    expect(await a.balances(CASH)).toEqual([-50_000]);
    Object.assign(server, { finance: true });
    await syncRounds(a, b);
    expect(await b.accountOf(id)).toBe(CASH);
    await expectSame(a, b, bank, [-50_000, 0]);
  });

  it('keeps an archived account on an entry edited elsewhere', async () => {
    const { a, b, bank, person, id } = await setup();
    await a.edit(person, id, { accountId: bank });
    await a.setAccountArchived(bank, true);
    await syncRounds(a, b);
    await b.edit(person, id, { amount: 900, direction: 'received' });
    await syncRounds(b, a);
    await expectSame(a, b, bank, [0, 900]);
  });
});
