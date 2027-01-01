import type { Model } from '@nozbe/watermelondb';

import type * as AccountsRepo from '../db/repositories/accounts';
import type * as ExpensesRepo from '../db/repositories/expenses';
import type * as PeopleRepo from '../db/repositories/people';
import type ExpenseAccount from '../db/models/ExpenseAccount';
import type Transaction from '../db/models/Transaction';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { personPayerRef } from '../lib/expensePayer';
import type * as SyncRunner from '../lib/sync/syncRunner';
import type * as Tombstones from '../lib/sync/tombstones';
import { CORE_TABLES, FINANCE_TABLES } from '../lib/sync/tombstones';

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

type Row = { id: string; [column: string]: unknown };
type StoredRow = Row & { _ins: number; _upd: number; _del: number | null };
type TableChanges = { created: Row[]; updated: Row[]; deleted: string[] };
type RpcArgs = { last_pulled_at?: number | null; changes?: Record<string, TableChanges> };

class FakeServer {
  tables = new Map<string, Map<string, StoredRow>>(
    [...CORE_TABLES, ...FINANCE_TABLES].map((t) => [t, new Map()]),
  );
  clock = 1000;
  duringPush?: (changes: Record<string, TableChanges>) => Promise<void>;

  constructor(
    readonly overlap = 0,
    readonly finance = true,
  ) {}

  live(table: string) {
    return [...this.tables.get(table)!.values()].filter((r) => r._del === null);
  }

  async rpc(name: string, args: RpcArgs) {
    const isFinance = name.includes('finance');
    if (isFinance && !this.finance)
      return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
    const tables = isFinance ? FINANCE_TABLES : CORE_TABLES;
    if (name.startsWith('pull')) return { data: this.pull(tables, args), error: null };
    this.push(tables, args.changes!);
    await this.duringPush?.(args.changes!);
    return { data: null, error: null };
  }

  private pull(tables: readonly string[], args: RpcArgs) {
    const cutoff = args.last_pulled_at ? args.last_pulled_at - this.overlap : 0;
    const changes = Object.fromEntries(
      tables.map((t) => {
        const rows = [...this.tables.get(t)!.values()];
        const live = rows.filter((r) => r._del === null);
        const strip = ({ _ins, _upd, _del, ...r }: StoredRow) => r;
        return [
          t,
          {
            created: live.filter((r) => r._ins > cutoff).map(strip),
            updated: live.filter((r) => r._ins <= cutoff && r._upd > cutoff).map(strip),
            deleted: rows.filter((r) => r._del !== null && r._del > cutoff).map((r) => r.id),
          },
        ];
      }),
    );
    return { changes, timestamp: ++this.clock };
  }

  private push(tables: readonly string[], changes: Record<string, TableChanges>) {
    for (const t of tables) {
      const stored = this.tables.get(t)!;
      for (const row of [...changes[t].created, ...changes[t].updated]) {
        const now = ++this.clock;
        stored.set(row.id, { ...row, _ins: stored.get(row.id)?._ins ?? now, _upd: now, _del: null });
      }
      for (const id of changes[t].deleted) {
        const row = stored.get(id);
        if (row) row._del = ++this.clock;
      }
    }
  }
}

jest.setTimeout(30000);

const WHEN = new Date(2026, 5, 1, 9);

function createDevice(server: FakeServer) {
  let loaded!: typeof AccountsRepo &
    typeof ExpensesRepo &
    typeof PeopleRepo &
    Pick<typeof Tombstones, 'recordTombstone'> &
    Pick<typeof SyncRunner, 'runSync' | 'countPendingChanges'> & {
      database: typeof import('../db/index').database;
    };
  jest.isolateModules(() => {
    loaded = {
      ...require('../db/repositories/accounts'),
      ...require('../db/repositories/expenses'),
      ...require('../db/repositories/people'),
      ...require('../lib/sync/syncRunner'),
      ...require('../lib/sync/tombstones'),
      database: require('../db/index').database,
    };
  });
  const find = async <M extends Model>(table: string, id: string) =>
    (await loaded.database.get<M>(table).query().fetch()).find((r) => r.id === id);
  return {
    ...loaded,
    sync: () => loaded.runSync(loaded.database, server as unknown as SyncRunner.SyncClient),
    pending: () => loaded.countPendingChanges(loaded.database),
    async debt(id: string) {
      const entry = await find<Transaction>('transactions', id);
      return entry
        ? { personId: entry.personId, amount: entry.amount, note: entry.note }
        : undefined;
    },
    payer: async (id: string) => (await find<ExpenseAccount>('expense_accounts', id))?.accountId,
    edit: (id: string, amount: number, note = 'food') =>
      loaded.updateExpense(id, { note, category: 'Food', amount, occurredAt: WHEN }),
  };
}
type Device = ReturnType<typeof createDevice>;

async function spend(device: Device, payerRef: string) {
  const { id } = await device.createExpense({
    note: 'food',
    category: 'Food',
    amount: -50000,
    occurredAt: WHEN,
    source: 'manual',
  });
  await device.setExpenseAccount(id, payerRef);
  return id;
}

async function syncRounds(...devices: Device[]) {
  for (let round = 0; round < 3; round++) for (const d of devices) await d.sync();
}

function trackDeletions(device: Device) {
  device.database
    .withChangesForTables([...CORE_TABLES, ...FINANCE_TABLES])
    .subscribe((changes) => {
      for (const { record, type } of changes ?? [])
        if (type === 'destroyed')
          device.recordTombstone(
            device.database,
            record.table as Tombstones.SyncedTable,
            record.id,
          );
    });
}

function sequence(seed: number) {
  let state = seed * 7919 + 13;
  return (limit: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * limit);
  };
}

const serverDebt = (server: FakeServer, id: string) => {
  const row = server.live('transactions').find((r) => r.id === id);
  return row && { personId: row.person_id, amount: row.amount, note: row.note };
};

describe.each([0, 5000])('expense payer sync with a cursor overlap of %i', (overlap) => {
  async function setup(payer: 'person' | 'cash' = 'person', finance = true, echoed = true) {
    const server = new FakeServer(overlap, finance);
    const a = createDevice(server);
    await a.ensureDefaultAccount(1);
    const areesh = (await a.createPerson('Areesh')).id;
    const bilal = (await a.createPerson('Bilal')).id;
    const id = await spend(a, payer === 'person' ? personPayerRef(areesh) : PRIMARY_ACCOUNT_ID);
    await a.sync();
    if (echoed) await a.sync();
    const debt = { personId: areesh, amount: 50000, note: 'food' };
    return { server, a, areesh, bilal, id, debt };
  }

  async function expectSettled(
    server: FakeServer,
    devices: Device[],
    id: string,
    debt: object | undefined,
  ) {
    for (const d of devices) {
      expect(await d.debt(id)).toEqual(debt);
      expect(await d.pending()).toBe(0);
    }
    expect(serverDebt(server, id)).toEqual(debt);
  }

  it.each([true, false])('keeps an entry binned and restored twice (finance: %s)', async (finance) => {
    const { server, a, id, debt } = await setup('person', finance);
    await a.moveExpenseToBin(id);
    await a.sync();
    await a.restoreExpense(id);
    await a.moveExpenseToBin(id);
    await a.restoreExpense(id);
    await a.sync();
    expect(serverDebt(server, id)).toEqual(debt);
    await syncRounds(a);
    expect(await a.debt(id)).toEqual(debt);
    expect(serverDebt(server, id)).toEqual(debt);
  });

  it('keeps an entry after switching person, cash, person between syncs', async () => {
    const { server, a, id, areesh, debt } = await setup();
    await a.setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    await a.sync();
    await a.setExpenseAccount(id, personPayerRef(areesh));
    await a.setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    await a.setExpenseAccount(id, personPayerRef(areesh));
    await syncRounds(a);
    await expectSettled(server, [a], id, debt);
  });

  it('keeps an entry restored while its deletion is being pushed', async () => {
    const { server, a, id, debt } = await setup();
    await a.moveExpenseToBin(id);
    server.duringPush = async (changes) => {
      if (!changes.transactions?.deleted.includes(id)) return;
      server.duringPush = undefined;
      await a.restoreExpense(id);
    };
    await a.sync();
    expect(server.duringPush).toBeUndefined();
    expect(await a.debt(id)).toEqual(debt);
    expect(await a.pending()).toBeGreaterThan(0);
    await syncRounds(a);
    await expectSettled(server, [a], id, debt);
  });

  it('updates an entry on a device that never received the payer link', async () => {
    const { server, a, id, debt } = await setup('person', false);
    const b = createDevice(server);
    await b.sync();
    expect(await b.payer(id)).toBeUndefined();
    expect(await b.debt(id)).toEqual(debt);
    await b.edit(id, -70000, 'dinner');
    await syncRounds(b, a);
    const edited = { ...debt, amount: 70000, note: 'dinner' };
    expect(await a.debt(id)).toEqual(edited);
    expect(await b.debt(id)).toEqual(edited);
    expect(serverDebt(server, id)).toEqual(edited);

    await b.moveExpenseToBin(id);
    expect(await b.debt(id)).toBeUndefined();
    await syncRounds(b, a);
    expect(await a.debt(id)).toBeUndefined();
  });

  it('keeps a payer chosen on a device whose link cannot sync', async () => {
    const { server, a, id, bilal } = await setup('cash', false);
    const b = createDevice(server);
    await b.sync();
    await b.setExpenseAccount(id, personPayerRef(bilal));
    await syncRounds(b, a);
    const debt = { personId: bilal, amount: 50000, note: 'food' };
    expect(await a.debt(id)).toEqual(debt);
    expect(serverDebt(server, id)).toEqual(debt);
  });

  it('removes the entry when the bin is the first change after creating it', async () => {
    const { server, a, id } = await setup('person', true, false);
    await a.moveExpenseToBin(id);
    await syncRounds(a);
    await expectSettled(server, [a], id, undefined);
  });

  it('removes the entry when the payer is cleared', async () => {
    const { server, a, id } = await setup();
    const b = createDevice(server);
    await b.sync();
    await b.sync();
    await a.clearExpenseAccount(id);
    a.recordTombstone(a.database, 'expense_accounts', id);
    expect(await a.debt(id)).toBeUndefined();
    await syncRounds(a, b);
    expect(await b.debt(id)).toBeUndefined();
  });

  it('settles on the last payer when both devices switch it', async () => {
    const { server, a, id, bilal, debt } = await setup();
    const b = createDevice(server);
    await b.sync();
    await b.sync();
    await a.setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    await b.setExpenseAccount(id, personPayerRef(bilal));
    await syncRounds(a, b);
    for (const d of [a, b]) expect(await d.payer(id)).toBe(personPayerRef(bilal));
    await expectSettled(server, [a, b], id, { ...debt, personId: bilal });
  });

  it.each(['amount first', 'payer first'])(
    'merges an amount edit with a payer switch, %s',
    async (order) => {
      const { server, a, id, areesh, debt } = await setup('cash');
      const b = createDevice(server);
      await b.sync();
      await a.edit(id, -70000);
      await b.setExpenseAccount(id, personPayerRef(areesh));
      await syncRounds(...(order === 'amount first' ? [a, b] : [b, a]));
      await expectSettled(server, [a, b], id, { ...debt, amount: 70000 });
    },
  );

  it('keeps the entry when one device bins and the other bins and restores', async () => {
    const { server, a, id, debt } = await setup();
    const b = createDevice(server);
    await b.sync();
    await a.moveExpenseToBin(id);
    await a.sync();
    await b.moveExpenseToBin(id);
    await b.restoreExpense(id);
    await syncRounds(b, a);
    await expectSettled(server, [a, b], id, debt);
  });

  it('applies a deletion made elsewhere when the first push was never acknowledged', async () => {
    const { server, a } = await setup();
    const { id } = await a.createExpense({
      note: 'tea',
      category: 'Food',
      amount: -900,
      occurredAt: WHEN,
      source: 'manual',
    });
    server.duringPush = async () => {
      server.duringPush = undefined;
      throw new Error('Network request failed');
    };
    await expect(a.sync()).rejects.toThrow('Network request failed');
    const b = createDevice(server);
    await b.sync();
    await b.permanentlyDeleteExpense(id);
    b.recordTombstone(b.database, 'expenses', id);
    await b.sync();
    await syncRounds(a, b);
    expect(server.live('expenses').some((r) => r.id === id)).toBe(false);
    for (const d of [a, b])
      expect((await d.fetchAllExpenses()).some((e) => e.id === id)).toBe(false);
  });

  it('keeps a payer set again after it was cleared', async () => {
    const { server, a, id, areesh, debt } = await setup();
    await a.clearExpenseAccount(id);
    a.recordTombstone(a.database, 'expense_accounts', id);
    await a.sync();
    await a.setExpenseAccount(id, personPayerRef(areesh));
    await syncRounds(a);
    expect(await a.payer(id)).toBe(personPayerRef(areesh));
    await expectSettled(server, [a], id, debt);
  });

  it('drops the debt everywhere when the payer is permanently deleted on one device', async () => {
    const { server, a, id, areesh } = await setup();
    const b = createDevice(server);
    await b.sync();
    trackDeletions(a);
    await a.permanentlyDeletePerson(areesh);
    await b.edit(id, -70000);
    await syncRounds(a, b);
    for (const d of [a, b]) expect(await d.payer(id)).toBe(personPayerRef(areesh));
    await expectSettled(server, [a, b], id, undefined);
  });

  it.each([1, 2, 3, 4, 5, 6])(
    'settles two devices on the ledger the expenses describe, sequence %i',
    async (seed) => {
      const { server, a, areesh, bilal, id } = await setup();
      const b = createDevice(server);
      await b.sync();
      [a, b].forEach(trackDeletions);
      const next = sequence(seed);
      for (let step = 1; step <= 14; step++) {
        const device = [a, b][next(2)];
        const actions = [
          () => device.edit(id, -step * 100, `note ${step}`),
          () => device.setExpenseAccount(id, personPayerRef(areesh)),
          () => device.setExpenseAccount(id, personPayerRef(bilal)),
          () => device.setExpenseAccount(id, PRIMARY_ACCOUNT_ID),
          () => device.moveExpenseToBin(id),
          () => device.restoreExpense(id),
          () => device.sync(),
          () => device.sync(),
        ];
        await actions[next(actions.length)]();
      }
      await syncRounds(a, b);
      await syncRounds(a, b);
      const [expense] = await a.fetchAllExpenses();
      const payer = await a.payer(id);
      expect(await b.payer(id)).toBe(payer);
      const personId = [areesh, bilal].find((p) => personPayerRef(p) === payer);
      const owed = personId && !expense.deletedAt;
      await expectSettled(
        server,
        [a, b],
        id,
        owed ? { personId, amount: Math.abs(expense.amount), note: expense.note } : undefined,
      );
    },
  );

  it('leaves ordinary entries alone', async () => {
    const { server, a, areesh } = await setup();
    await a.createEntry(areesh, { amount: 900, direction: 'gave', occurredAt: WHEN });
    const b = createDevice(server);
    await syncRounds(a, b);
    for (const d of [a, b])
      expect(await d.database.get('transactions').query().fetchCount()).toBe(2);
  });
});
