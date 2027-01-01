import { PRIMARY_ACCOUNT_ID as CASH } from '../lib/accountMeta';
import { personPayerRef } from '../lib/expensePayer';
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

const AMOUNT = 50_000;

async function setup(overlap: number, finance: boolean) {
  const server = new FakeServer(overlap, finance);
  const a = createSyncDevice(server);
  await a.ensureDefaultAccount(1);
  const bank = (await a.createAccount({ name: 'Bank', kind: 'bank' })).id;
  const person = (await a.createPerson('Areesh')).id;
  const { id } = await a.createEntry(person, {
    amount: AMOUNT,
    direction: 'gave',
    note: 'loan',
    occurredAt: new Date(2026, 5, 1, 9),
    accountId: CASH,
  });
  await syncRounds(a);
  const b = createSyncDevice(server);
  await syncRounds(b, a);
  const undo = await a.undoable(person, id);
  const remove = () => a.deleteEntryRecord(person, id);
  return { server, a, b, bank, person, id, undo, remove };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const figures = async (device: SyncDevice, person: string) => ({
  ids: (await device.entries()).map((e) => e.id),
  person: await device.personBalance(person),
  cash: await device.accountBalance(CASH),
});

const reply = (server: FakeServer, name: string, after: () => Promise<unknown> | void) => {
  const rpc = server.rpc.bind(server);
  const spy = jest.spyOn(server, 'rpc').mockImplementation(async (called, args) => {
    const result = await rpc(called, args);
    if (called !== name) return result;
    spy.mockRestore();
    await after();
    return result;
  });
  return spy;
};

const loseReply = () => {
  throw new Error('Network request failed');
};

const MOMENTS: Record<string, (s: Setup) => Promise<unknown>> = {
  'before any sync': async ({ remove, undo }) => {
    await remove();
    await undo();
  },
  'after a sync that was pushing something else': async ({ server, a, remove, undo }) => {
    await a.createPerson('Bilal');
    reply(server, 'push_changes', remove);
    await a.sync();
    await undo();
  },
  'while a sync pushes something else': async ({ server, a, remove, undo }) => {
    await a.createPerson('Bilal');
    reply(server, 'push_changes', async () => {
      await remove();
      await undo();
    });
    await a.sync();
  },
  'while the late deletion is being sent': async ({ server, a, remove, undo }) => {
    await a.createPerson('Bilal');
    reply(server, 'push_changes', async () => {
      await remove();
      reply(server, 'push_changes', undo);
    });
    await a.sync();
  },
  'while its deletion is pushed': async ({ server, a, remove, undo }) => {
    await remove();
    reply(server, 'push_changes', undo);
    await a.sync();
  },
  'after the sync': async ({ a, remove, undo }) => {
    await remove();
    await a.sync();
    await undo();
  },
  'after every device saw the deletion': async ({ a, b, remove, undo }) => {
    await remove();
    await syncRounds(a, b);
    expect(await b.entries()).toEqual([]);
    await undo();
  },
  'after the reply to the push was lost': async ({ server, a, remove, undo }) => {
    await remove();
    reply(server, 'push_changes', loseReply);
    await expect(a.sync()).rejects.toThrow('Network');
    await undo();
  },
  'after the reply to the account push was lost': async ({ server, a, remove, undo }) => {
    await remove();
    const spy = reply(server, 'push_finance_changes', loseReply);
    await a.sync().catch(() => {});
    spy.mockRestore();
    await undo();
  },
};

describe.each([
  [0, true],
  [5000, true],
  [0, false],
  [5000, false],
])('undoing a deleted entry with an account, overlap %i, finance tables %s', (overlap, finance) => {
  it.each(Object.keys(MOMENTS))('keeps both balances %s', async (moment) => {
    const s = await setup(overlap, finance);
    await MOMENTS[moment](s);
    await syncRounds(s.a, s.b);
    await syncRounds(s.b, s.a);
    const fresh = createSyncDevice(s.server);
    await syncRounds(fresh);

    const expected = { ids: [s.id], person: AMOUNT, cash: -AMOUNT };
    expect(await figures(s.a, s.person)).toEqual(expected);
    for (const other of [s.b, fresh]) {
      if (finance) expect(await figures(other, s.person)).toEqual(expected);
      else {
        expect((await other.entries()).map((e) => e.id)).toEqual([s.id]);
        expect(await other.personBalance(s.person)).toBe(AMOUNT);
      }
    }
    expect(s.server.live('transactions').map((r) => r.id)).toEqual([s.id]);
    expect(s.server.live('transfers').map((r) => r.id)).toEqual(finance ? [s.id] : []);
    for (const device of [s.a, s.b]) expect(await device.pending()).toBe(0);
  });

  it('can delete for good after an undo', async () => {
    const s = await setup(overlap, finance);
    await MOMENTS['after the sync'](s);
    await s.a.sync();
    await s.remove();
    await syncRounds(s.a, s.b);
    for (const device of [s.a, s.b]) {
      expect(await device.entries()).toEqual([]);
      expect(await device.personBalance(s.person)).toBe(0);
    }
    expect(await s.a.accountBalance(CASH)).toBe(0);
    expect(s.server.live('transactions')).toEqual([]);
    expect(s.server.live('transfers')).toEqual([]);
  });

  it('brings the account back when another device deletes and undoes the entry', async () => {
    const s = await setup(overlap, finance);
    const undo = await s.b.undoable(s.person, s.id);
    await s.b.deleteEntryRecord(s.person, s.id);
    await syncRounds(s.b, s.a);
    expect(await figures(s.a, s.person)).toEqual({ ids: [], person: 0, cash: 0 });
    await undo();
    await syncRounds(s.b, s.a);
    expect(await figures(s.a, s.person)).toEqual({ ids: [s.id], person: AMOUNT, cash: -AMOUNT });
  });
});

describe.each(['pull_changes', 'pull_finance_changes', 'push_changes', 'push_finance_changes'])(
  'undoing just after the reply to %s',
  (name) => {
    it('keeps the entry and its account at every step of the sync', async () => {
      const { server, a, person, id, remove, undo } = await setup(5000, true);
      for (let steps = 0; steps < 50; steps += 2) {
        await remove();
        if (name.startsWith('pull')) {
          reply(server, 'push_finance_changes', loseReply);
          await expect(a.sync()).rejects.toThrow('Network');
        }
        let undone: Promise<unknown> = Promise.resolve();
        reply(server, name, () => {
          undone = (async () => {
            for (let i = 0; i < steps; i++) await Promise.resolve();
            return undo();
          })();
        });
        await a.sync();
        expect(await undone).toBe(true);
        await a.sync();
        await a.sync();
        expect({ steps, ...(await figures(a, person)) }).toEqual({
          steps,
          ids: [id],
          person: AMOUNT,
          cash: -AMOUNT,
        });
      }
      expect(server.live('transfers').map((r) => r.id)).toEqual([id]);
    });
  },
);

describe.each([0, 5000])('a cleared account merged with another change, overlap %i', (overlap) => {
  it.each(['cleared first', 'changed first'])('never leaves a transfer in the bin, %s', async (order) => {
    const { server, a, b, bank, person, id } = await setup(overlap, true);
    await a.edit(person, id, { direction: 'received' });
    await a.edit(person, id, { accountId: null });
    await b.edit(person, id, { accountId: bank });
    await syncRounds(...(order === 'cleared first' ? [a, b] : [b, a]));
    for (const device of [a, b]) {
      expect(await device.fetchAllTransfers()).toEqual([]);
      const [row] = await device.transferRows();
      expect(row.deletedAt).toBeGreaterThan(0);
      expect([row.fromAccountId, row.toAccountId]).toContain(personPayerRef(person));
      expect(await device.accountBalance(CASH)).toBe(0);
      expect(await device.accountBalance(bank)).toBe(0);
      expect(await device.personBalance(person)).toBe(-AMOUNT);
      expect(await device.pending()).toBe(0);
    }
    await b.edit(person, id, { accountId: bank });
    await syncRounds(b, a);
    for (const device of [a, b]) expect(await device.accountBalance(bank)).toBe(AMOUNT);
    expect(server.live('transfers')).toHaveLength(1);
  });
});

describe.each([0, 5000])('a deletion another device only received, overlap %i', (overlap) => {
  const expectKept = async ({ a, b, person, id }: Setup) => {
    await syncRounds(b, a);
    const expected = { ids: [id], person: AMOUNT, cash: -AMOUNT };
    expect(await figures(a, person)).toEqual(expected);
    expect(await figures(b, person)).toEqual(expected);
  };

  it('is not sent again after its sync was cut off', async () => {
    const s = await setup(overlap, true);
    await s.remove();
    await s.a.sync();
    await s.b.createPerson('Bilal');
    reply(s.server, 'push_changes', loseReply);
    await expect(s.b.sync()).rejects.toThrow();
    await s.undo();
    await s.a.sync();
    await expectKept(s);
  });

  it('is not sent when the entry comes back before that sync ends', async () => {
    const s = await setup(overlap, true);
    await s.remove();
    await s.a.sync();
    await s.b.createPerson('Bilal');
    reply(s.server, 'push_changes', async () => {
      await s.undo();
      await s.a.sync();
    });
    await s.b.sync();
    await expectKept(s);
  });

  it('is not sent twice by the device that made it', async () => {
    const s = await setup(overlap, true);
    const undoOnB = await s.b.undoable(s.person, s.id);
    await s.b.deleteEntryRecord(s.person, s.id);
    await s.b.createPerson('Bilal');
    reply(s.server, 'push_finance_changes', loseReply);
    await expect(s.b.sync()).rejects.toThrow();
    await undoOnB();
    await s.b.sync();
    await expectKept(s);
  });
});
