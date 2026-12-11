import { Database } from '@nozbe/watermelondb';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import { PersonEntry } from '../data/mockPeople';
import { calculateBalance, isSettled } from '../lib/balance';
import { formatAmount } from '../lib/money';
import { resolveAmount } from '../lib/amountExpression';
import { paisasToRaw } from '../lib/amountInput';
import { computeStats, groupEntries } from '../components/people/personStats';
import { formatFigure } from '../components/people/ledger';
import { isoDateFor } from '../lib/dateGroup';
import schema from '../db/schema';
import migrations from '../db/migrations';
import { Expense, LogSheetRecord, Person, Transaction } from '../db/models';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return {
    database: new DB({ adapter, modelClasses: [m.Expense, m.Person, m.Transaction, m.LogSheetRecord] }),
  };
});

import { database } from '../db/index';
import {
  createEntry,
  createPerson,
  fetchAllPeople,
  fetchAllPeopleRaw,
  permanentlyDeletePerson,
  replaceAllPeople,
} from '../db/repositories/people';
import { usePeopleStore } from '../store/usePeopleStore';

void Database; void LokiJSAdapter; void schema; void migrations; void Expense; void LogSheetRecord; void Person; void Transaction;

let seq = 0;
function entry(direction: 'gave' | 'received', amount: number, at: Date, id?: string): PersonEntry {
  return { id: id ?? `e${seq++}`, direction, amount, occurredAt: at.getTime(), date: isoDateFor(at), time: '' };
}
const gave = (a: number) => ({ amount: a, direction: 'gave' as const });
const got = (a: number) => ({ amount: a, direction: 'received' as const });
const TODAY = '2026-12-08';

describe('large and decimal amounts', () => {
  const rupees = [100000, 150000, 200000, 1000000, 10000000, 100000000, 1000000000, 9999999999];
  it.each(rupees)('rupee value %d balances, settles to exactly 0 and formats in full', (r) => {
    const p = r * 100;
    expect(calculateBalance([gave(p)])).toBe(p);
    expect(calculateBalance([gave(p), got(p)])).toBe(0);
    expect(isSettled(calculateBalance([gave(p), got(p)]))).toBe(true);
    const f = formatAmount(p);
    expect(f).not.toMatch(/e\+|E/);
    expect(f.replace(/[^0-9]/g, '')).toBe(String(r));
  });

  it('formats grouping and decimals', () => {
    expect(formatAmount(10000000099)).toContain('10,00,00,000.99');
    expect(formatAmount(10000099)).toContain('1,00,000.99');
    expect(formatAmount(1)).toContain('0.01');
    expect(formatAmount(999999999999)).toContain('9,99,99,99,999.99');
    expect(formatAmount(150000 * 100)).toContain('1,50,000');
    expect(formatFigure(-12345)).toBe('123.45');
  });

  it('typed amounts up to the app limit resolve exactly', () => {
    const cases: [string, number][] = [
      ['100000.99', 10000099],
      ['0.01', 1],
      ['0.1', 10],
      ['9999999999.99', 999999999999],
      ['1000000', 100000000],
      ['10000000', 1000000000],
      ['1234567890.07', 123456789007],
    ];
    for (const [raw, paisas] of cases) {
      const r = resolveAmount(raw);
      expect(r.ok && r.paisas).toBe(paisas);
      expect(paisasToRaw(paisas)).toBe(raw === '0.1' ? '0.1' : raw);
    }
  });

  it('rejects amounts beyond the limit and zero', () => {
    expect(resolveAmount('10000000000').ok).toBe(false);
    expect(resolveAmount('99999999999999').ok).toBe(false);
    expect(resolveAmount('0').ok).toBe(false);
    expect(resolveAmount('0.004').ok).toBe(false);
  });

  it('every paisa value 0..20000 round-trips through the keypad string', () => {
    for (let p = 1; p <= 20000; p++) {
      const r = resolveAmount(paisasToRaw(p));
      if (!r.ok || r.paisas !== p) throw new Error(`drift at ${p}`);
    }
  });

  it('thousands of 0.01 entries sum exactly with no float drift', () => {
    const entries = Array.from({ length: 5000 }, () => gave(1));
    expect(calculateBalance(entries)).toBe(5000);
    expect(calculateBalance([...entries, ...entries.map(() => got(1))])).toBe(0);
  });

  it('balance stays exact when sums exceed one entry limit', () => {
    const max = 999999999999;
    const entries = Array.from({ length: 1000 }, () => gave(max));
    expect(calculateBalance(entries)).toBe(max * 1000);
    expect(Number.isSafeInteger(max * 1000)).toBe(true);
    expect(formatAmount(max * 1000)).toContain('99,99,99,99,99,990');
  });
});

describe('zero handling', () => {
  it('never produces negative zero', () => {
    const b = calculateBalance([gave(5), got(5)]);
    expect(Object.is(b, -0)).toBe(false);
    expect(Object.is(calculateBalance([]), 0)).toBe(true);
    expect(formatAmount(b)).not.toContain('-');
    expect(formatAmount(-0)).not.toContain('-');
  });
  it('running balance after exact settle is 0 not -0', () => {
    const base = new Date(2026, 5, 1, 10).getTime();
    const es = [gave(700), got(700)].map((e, i) => ({
      ...e, id: `z${i}`, date: '2026-06-01', time: '', occurredAt: base + i * 1000,
    }));
    const items = groupEntries(es, TODAY, 'en').flatMap((g) => g.items);
    expect(items.every((i) => !Object.is(i.runningBalance, -0))).toBe(true);
    expect(items[0].runningBalance).toBe(0);
  });
});

describe('running balance ordering', () => {
  it('computes oldest-first running balance for hundreds of mixed entries, displayed newest-first', () => {
    const entries: PersonEntry[] = [];
    let expected = 0;
    const expectedById = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const dir = i % 3 === 0 ? 'received' : 'gave';
      const amount = 1 + ((i * 7919) % 100000) * 13;
      expected += dir === 'gave' ? amount : -amount;
      const e = entry(dir, amount, new Date(2026, 0, 1, 0, i), `m${i}`);
      expectedById.set(e.id, expected);
      entries.push(e);
    }
    const shuffled = [...entries].sort((a, b) => ((a.amount * 31) % 17) - ((b.amount * 31) % 17));
    const groups = groupEntries(shuffled, TODAY, 'en');
    const items = groups.flatMap((g) => g.items);
    expect(items).toHaveLength(400);
    for (const it of items) expect(it.runningBalance).toBe(expectedById.get(it.entry.id));
    expect(items[0].runningBalance).toBe(calculateBalance(entries));
    for (let i = 1; i < items.length; i++) {
      expect(items[i - 1].entry.occurredAt).toBeGreaterThanOrEqual(items[i].entry.occurredAt);
    }
  });

  it('out-of-order dates: backdated entry rewrites later running balances', () => {
    const a = entry('gave', 1000, new Date(2026, 2, 10), 'a');
    const c = entry('received', 400, new Date(2026, 2, 12), 'c');
    const backdated = entry('gave', 500, new Date(2026, 2, 5), 'b');
    const items = groupEntries([c, a, backdated], TODAY, 'en').flatMap((g) => g.items);
    expect(items.map((i) => [i.entry.id, i.runningBalance])).toEqual([['c', 1100], ['a', 1500], ['b', 500]]);
  });

  it('same timestamp: input order is newest-first (createdAt desc) and balances stay consistent', () => {
    const t = new Date(2026, 2, 10, 12);
    const newest = entry('received', 300, t, 'n');
    const older = entry('gave', 1000, t, 'o');
    const items = groupEntries([newest, older], TODAY, 'en').flatMap((g) => g.items);
    expect(items.map((i) => i.entry.id)).toEqual(['n', 'o']);
    expect(items.map((i) => i.runningBalance)).toEqual([700, 1000]);
  });

  it('groups split by calendar day and final running balance equals calculateBalance', () => {
    const es = [
      entry('gave', 100, new Date(2026, 11, 8, 9)),
      entry('gave', 200, new Date(2026, 11, 8, 10)),
      entry('received', 50, new Date(2026, 11, 7, 23, 59)),
    ];
    const groups = groupEntries(es, TODAY, 'en');
    expect(groups.map((g) => g.items.length)).toEqual([2, 1]);
    expect(groups[0].items[0].runningBalance).toBe(calculateBalance(es));
  });
});

describe('settle up and over-payment', () => {
  it('settle-up amount direction: owed to you -> received; you owe -> gave; reaches exactly 0', () => {
    const owed = [gave(1234567), got(234567)];
    const b = calculateBalance(owed);
    expect(b).toBe(1000000);
    expect(calculateBalance([...owed, got(Math.abs(b))])).toBe(0);
    const owe = [got(55555), gave(5)];
    const b2 = calculateBalance(owe);
    expect(b2).toBeLessThan(0);
    expect(calculateBalance([...owe, gave(Math.abs(b2))])).toBe(0);
  });
  it('over-payment flips direction and hero/row sign conventions', () => {
    const es = [gave(100000), got(150000)];
    expect(calculateBalance(es)).toBe(-50000);
    expect(formatAmount(calculateBalance(es))).toBe(formatAmount(-50000));
    expect(formatAmount(-50000)).toContain('-');
    expect(formatAmount(Math.abs(-50000))).not.toContain('-');
  });
  it('paisa-level over-payment of 1 paisa is detected', () => {
    expect(calculateBalance([gave(10000099), got(10000100)])).toBe(-1);
    expect(isSettled(-1)).toBe(false);
  });
});

describe('stats and People tab totals', () => {
  const peopleSet = [
    { deletedAt: undefined, entries: [gave(10000099), got(99)] },
    { deletedAt: undefined, entries: [got(250000), gave(50000)] },
    { deletedAt: undefined, entries: [gave(1), got(1)] },
    { deletedAt: 123, entries: [gave(99999999)] },
  ];
  const tab = (people: typeof peopleSet) => {
    const balances = people.filter((p) => !p.deletedAt).map((p) => calculateBalance(p.entries));
    return {
      receive: balances.filter((b) => b > 0).reduce((s, b) => s + b, 0),
      pay: balances.filter((b) => b < 0).reduce((s, b) => s + Math.abs(b), 0),
    };
  };
  it('you will get / you owe sums match per-person balances and exclude binned people', () => {
    expect(tab(peopleSet)).toEqual({ receive: 10000000, pay: 200000 });
  });
  it('receive - pay equals total given - total received across active people', () => {
    const active = peopleSet.filter((p) => !p.deletedAt);
    const stats = active.map((p) => computeStats(p.entries.map((e, i) => entry(e.direction, e.amount, new Date(2026, 0, 1, i))), TODAY, 'en'));
    const given = stats.reduce((s, x) => s + x.totalGave, 0);
    const received = stats.reduce((s, x) => s + x.totalReceived, 0);
    const t = tab(peopleSet);
    expect(t.receive - t.pay).toBe(given - received);
  });
  it('restoring a binned person adds them back to totals', () => {
    const restored = peopleSet.map((p) => ({ ...p, deletedAt: undefined }));
    expect(tab(restored).receive).toBe(10000000 + 99999999);
  });
  it('computeStats totals and count', () => {
    const es = [entry('gave', 100, new Date(2026, 0, 1)), entry('received', 30, new Date(2026, 0, 2))];
    const s = computeStats(es, TODAY, 'en');
    expect(s).toMatchObject({ totalGave: 100, totalReceived: 30, count: 2 });
    expect(computeStats([], TODAY, 'en')).toMatchObject({ count: 0, lastActivity: null });
  });
});

describe('persistence round trip (WatermelonDB loki in-memory)', () => {
  beforeEach(async () => {
    await database.write(async () => {
      await database.unsafeResetDatabase();
    });
    usePeopleStore.setState({ people: [], hydrated: false });
  });

  it('stores exact large and decimal amounts and returns them via the store', async () => {
    const id = await usePeopleStore.getState().addPerson('Ali', '0300');
    const amounts = [10000099, 1, 999999999999, 100000000, 15000000];
    for (let i = 0; i < amounts.length; i++) {
      await usePeopleStore.getState().addEntry(id, {
        amount: amounts[i], direction: i % 2 ? 'received' : 'gave', occurredAt: new Date(2026, 0, 1 + i),
      });
    }
    const p = usePeopleStore.getState().people.find((x) => x.id === id)!;
    expect(p.entries.map((e) => e.amount).sort((a, b) => a - b)).toEqual([...amounts].sort((a, b) => a - b));
    expect(calculateBalance(p.entries)).toBe(10000099 - 1 + 999999999999 - 100000000 + 15000000);
    await usePeopleStore.getState().hydrate();
    const again = usePeopleStore.getState().people.find((x) => x.id === id)!;
    expect(calculateBalance(again.entries)).toBe(calculateBalance(p.entries));
    expect(again.phone).toBe('0300');
  });

  it('same-time entries come back newest-created first', async () => {
    const person = await createPerson('Z');
    const at = new Date(2026, 4, 5, 10);
    await createEntry(person.id, { amount: 1, direction: 'gave', occurredAt: at }, new Date(2026, 4, 5, 10, 0, 1));
    await createEntry(person.id, { amount: 2, direction: 'gave', occurredAt: at }, new Date(2026, 4, 5, 10, 0, 2));
    const [p] = await fetchAllPeople();
    expect(p.entries.map((e) => e.amount)).toEqual([2, 1]);
  });

  it('bin and restore a person keep entries and totals; permanent delete removes entries', async () => {
    const id = await usePeopleStore.getState().addPerson('Bina');
    await usePeopleStore.getState().addEntry(id, { amount: 500000, direction: 'gave', occurredAt: new Date() });
    await usePeopleStore.getState().moveToBin(id);
    let p = (await fetchAllPeople()).find((x) => x.id === id)!;
    expect(p.deletedAt).toBeDefined();
    expect(calculateBalance(p.entries)).toBe(500000);
    await usePeopleStore.getState().restorePerson(id);
    p = (await fetchAllPeople()).find((x) => x.id === id)!;
    expect(p.deletedAt).toBeUndefined();
    expect(p.entries).toHaveLength(1);
    await usePeopleStore.getState().permanentlyDelete(id);
    expect(await fetchAllPeople()).toHaveLength(0);
    expect(await database.get('transactions').query().fetchCount()).toBe(0);
  });

  it('permanent delete only removes that persons entries', async () => {
    const a = await createPerson('A');
    const b = await createPerson('B');
    await createEntry(a.id, { amount: 1, direction: 'gave', occurredAt: new Date() });
    await createEntry(b.id, { amount: 2, direction: 'gave', occurredAt: new Date() });
    await permanentlyDeletePerson(a.id);
    const rest = await fetchAllPeople();
    expect(rest).toHaveLength(1);
    expect(rest[0].entries[0].amount).toBe(2);
  });

  it('backup export then replace restores identical balances, notes and bin state', async () => {
    const a = await createPerson('A', undefined, new Date(2026, 0, 1));
    await createEntry(a.id, { amount: 10000099, direction: 'gave', note: 'loan', occurredAt: new Date(2026, 0, 2) });
    await createEntry(a.id, { amount: 99, direction: 'received', occurredAt: new Date(2026, 0, 3) });
    await usePeopleStore.getState().moveToBin(a.id);
    const raw = await fetchAllPeopleRaw();
    const json = JSON.parse(JSON.stringify(raw));
    await replaceAllPeople(json);
    const [p] = await fetchAllPeople();
    expect(calculateBalance(p.entries)).toBe(10000000);
    expect(p.entries.find((e) => e.amount === 10000099)?.note).toBe('loan');
    expect(p.deletedAt).toBeDefined();
  });

  it('udhaar entries never touch the expenses table', async () => {
    const a = await createPerson('A');
    await createEntry(a.id, { amount: 123456, direction: 'gave', occurredAt: new Date() });
    expect(await database.get('expenses').query().fetchCount()).toBe(0);
  });

  it('migration/model: amount column is stored as number and survives reload of the record', async () => {
    const a = await createPerson('A');
    const e = await createEntry(a.id, { amount: 999999999999, direction: 'received', occurredAt: new Date(2026, 1, 1) });
    const rec = await database.get<Transaction>('transactions').find(e.id);
    expect(rec.amount).toBe(999999999999);
    expect(typeof rec.amount).toBe('number');
  });
});

afterAll(() => {
  const loki = (database.adapter as any).underlyingAdapter?._driver?.loki;
  loki?.close?.();
});
