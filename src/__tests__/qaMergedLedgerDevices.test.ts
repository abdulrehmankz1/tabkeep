import { PRIMARY_ACCOUNT_ID as CASH } from '../lib/accountMeta';
import { movementFromTransfer, movementSides } from '../lib/entryMovement';
import { personPayerRef } from '../lib/expensePayer';
import { incomingEntryId } from '../lib/incomingEntryId';
import { FakeServer } from '../testUtils/fakeSyncServer';
import { createSyncDevice, SyncDevice, syncRounds } from '../testUtils/syncDevice';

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

const REQUEST = '11111111-2222-4333-8444-555555555555';
const ACCEPTED = incomingEntryId(REQUEST);
const WHEN = new Date(2026, 5, 1, 9);
const figures = (amount: number) => ({
  amount,
  direction: 'received' as const,
  occurredAt: WHEN.getTime(),
});

async function setup(overlap: number) {
  const server = new FakeServer(overlap);
  const a = createSyncDevice(server);
  await a.ensureDefaultAccount(1);
  const bank = (await a.createAccount({ name: 'Bank', kind: 'bank', balanceStartAt: 1 })).id;
  const names = ['Areesh', 'Bilal', 'Sana'];
  const people: string[] = [];
  for (const name of names) people.push((await a.createPerson(name)).id);
  await syncRounds(a);
  const b = createSyncDevice(server);
  await syncRounds(b, a);
  return { server, a, b, bank, people };
}

async function snapshot(device: SyncDevice, bank: string, people: string[]) {
  const entries = await device.entries();
  return {
    entries: entries
      .map((e) => [e.id, e.personId, e.direction, e.amount, +e.occurredAt].join(' '))
      .sort(),
    movements: (await device.fetchAllTransfers())
      .map((t) => [t.id, t.fromAccountId, t.toAccountId, t.amount].join(' '))
      .sort(),
    cash: await device.accountBalance(CASH),
    bank: await device.accountBalance(bank),
    people: await Promise.all(people.map((p) => device.personBalance(p))),
    pending: await device.pending(),
  };
}

async function expectMovementsMatch(device: SyncDevice) {
  const entries = new Map((await device.entries()).map((e) => [e.id, e]));
  const present = new Set((await device.fetchAllPeople()).map((p) => p.id));
  const expenseIds = new Set(await device.database.get('expenses').query().fetchIds());
  for (const t of await device.fetchAllTransfers()) {
    const movement = movementFromTransfer(t)!;
    const entry = entries.get(t.id);
    expect(expenseIds.has(t.id)).toBe(false);
    if (!entry) expect(present.has(movement.personId)).toBe(false);
    else
      expect(t).toMatchObject({
        ...movementSides(entry.direction, movement.accountId, entry.personId),
        amount: entry.amount,
        occurredAt: +entry.occurredAt,
      });
  }
}

function sequence(seed: number) {
  let state = seed * 7919 + 13;
  return (limit: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * limit);
  };
}

const EXPECTED_ERRORS = /in the bin|not found|already deleted|does not belong/;

describe.each([0, 5000])('two phones using every ledger feature, overlap %i', (overlap) => {
  it('counts a request accepted on both phones under different people once', async () => {
    const { server, a, b, bank, people } = await setup(overlap);
    await a.addIncomingEntryRecord(people[0], REQUEST, figures(700));
    await a.edit(people[0], ACCEPTED, { accountId: CASH });
    await b.addIncomingEntryRecord(people[1], REQUEST, figures(700));
    await syncRounds(a, b);
    await syncRounds(b, a);
    const shown = await snapshot(a, bank, people);
    expect(await snapshot(b, bank, people)).toEqual(shown);
    expect(shown).toMatchObject({ cash: 700, bank: 0, pending: 0 });
    expect(shown.people.filter((balance) => balance !== 0)).toEqual([-700]);
    await expectMovementsMatch(a);
    expect(server.live('transfers')).toHaveLength(1);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('agrees everywhere, sequence %i', async (seed) => {
    const { server, a, b, bank, people } = await setup(overlap);
    const next = sequence(seed);
    const undos = new Map<SyncDevice, () => Promise<unknown>>();
    let expenseIds: string[] = [];
    const log: string[] = [];

    const act = async (device: SyncDevice) => {
      const entries = (await device.entries()).filter((e) => !expenseIds.includes(e.id));
      const entry = entries[next(entries.length)];
      const person = people[next(people.length)];
      const amount = (1 + next(900)) * 100;
      const accountId = [CASH, bank, null][next(3)];
      const direction = next(2) ? ('gave' as const) : ('received' as const);
      const actions = {
        add: () => device.createEntry(person, { amount, direction, occurredAt: WHEN, accountId }),
        edit: async () =>
          entry && device.edit(entry.personId, entry.id, { amount, direction }),
        move: async () => entry && device.edit(entry.personId, entry.id, { accountId }),
        remove: async () => {
          if (!entry) return;
          const undo = await device.undoable(entry.personId, entry.id);
          await device.deleteEntryRecord(entry.personId, entry.id);
          undos.set(device, undo);
        },
        undo: async () => {
          await undos.get(device)?.();
          undos.delete(device);
        },
        accept: () => device.addIncomingEntryRecord(person, REQUEST, figures(amount)),
        expense: async () => {
          const expense = await device.database.write(() =>
            device.database.get<any>('expenses').create((e) => {
              e.amount = -amount;
              e.category = 'Food';
              e.source = 'manual';
              e.occurredAt = WHEN;
              e.createdAt = WHEN;
            }),
          );
          expenseIds = [...expenseIds, expense.id];
          await device.setExpenseAccount(expense.id, personPayerRef(person));
        },
        dropPerson: async () => {
          if (next(4) === 0) await device.permanentlyDeletePerson(person);
        },
      };
      const names = Object.keys(actions) as (keyof typeof actions)[];
      const name = names[next(names.length)];
      log.push(`${device === a ? 'a' : 'b'} ${name}`);
      await actions[name]().catch((error: unknown) => {
        if (!EXPECTED_ERRORS.test(String(error))) throw error;
      });
    };

    for (let step = 0; step < 24; step++) {
      const device = [a, b][next(2)];
      if (next(3) > 0) {
        await act(device);
        continue;
      }
      log.push(`${device === a ? 'a' : 'b'} sync`);
      server.duringPush = async () => {
        server.duringPush = undefined;
        await act([a, b][next(2)]);
      };
      await device.sync();
      server.duringPush = undefined;
    }
    await syncRounds(a, b);
    await syncRounds(b, a);
    const shown = { log, ...(await snapshot(a, bank, people)) };
    expect({ log, ...(await snapshot(b, bank, people)) }).toEqual(shown);
    const fresh = createSyncDevice(server);
    await syncRounds(fresh);
    expect({ log, ...(await snapshot(fresh, bank, people)) }).toEqual(shown);
    expect(shown.pending).toBe(0);
    await expectMovementsMatch(a);
  });
});
