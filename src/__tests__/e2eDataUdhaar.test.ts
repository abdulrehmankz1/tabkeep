import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: [m.Expense, m.Person, m.Transaction, m.LogSheetRecord] }) };
});

let mockPicked: { canceled: boolean; result?: { text: () => Promise<string> } } = { canceled: true };
jest.mock('expo-file-system', () => ({
  File: class {
    static pickFileAsync: jest.Mock = jest.fn(async () => mockPicked);
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

import { database } from '../db/index';
import { computeStats, groupEntries } from '../components/people/personStats';
import { MockPerson } from '../data/mockPeople';
import { Transaction } from '../db/models';
import { fetchAllPeopleRaw, RawPersonRecord, replaceAllPeople } from '../db/repositories/people';
import { resolveAmount } from '../lib/amountExpression';
import { paisasToRaw } from '../lib/amountInput';
import { createBackupPayload, importBackup } from '../lib/backup';
import { calculateBalance, isSettled } from '../lib/balance';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { groupCategoryTotals } from '../lib/categories';
import { isoDateFor } from '../lib/dateGroup';
import { isInMonth } from '../lib/monthFilter';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';

const DAY = 86400000;
const REAL_TIMERS = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
  'setTimeout', 'clearTimeout',
] as const;
const tick = (ms = 1) => jest.setSystemTime(Date.now() + ms);
const store = () => usePeopleStore.getState();
const big = (xs: number[]) => Number(xs.reduce((s, x) => s + BigInt(x), 0n));

function typed(raw: string): number {
  const r = resolveAmount(raw);
  if (!r.ok) throw new Error(`keypad rejected ${raw}`);
  return r.paisas;
}

interface RefRow {
  id: string;
  dir: 'gave' | 'received';
  amt: number;
  at: number;
  seq: number;
}
interface RefPerson {
  id: string;
  name: string;
  binned: boolean;
  rows: RefRow[];
}
let ref: RefPerson[] = [];
let seq = 0;

async function addPerson(name: string, phone?: string): Promise<string> {
  tick();
  const id = await store().addPerson(name, phone);
  ref.push({ id, name, binned: false, rows: [] });
  return id;
}
async function entry(personId: string, dir: 'gave' | 'received', amt: number, at: Date, note?: string) {
  tick();
  const before = new Set(store().people.find((p) => p.id === personId)?.entries.map((e) => e.id) ?? []);
  await store().addEntry(personId, { amount: amt, direction: dir, occurredAt: at, note });
  const created = store().people.find((p) => p.id === personId)!.entries.filter((e) => !before.has(e.id));
  expect(created).toHaveLength(1);
  ref.find((p) => p.id === personId)!.rows.push({ id: created[0].id, dir, amt, at: at.getTime(), seq: seq++ });
  return created[0].id;
}

const signed = (r: RefRow) => (r.dir === 'gave' ? r.amt : -r.amt);
const refBalance = (p: RefPerson) => big(p.rows.map(signed));
function refRunning(p: RefPerson): Map<string, number> {
  const ordered = [...p.rows].sort((a, b) => a.at - b.at || a.seq - b.seq);
  const out = new Map<string, number>();
  let running = 0n;
  for (const r of ordered) {
    running += BigInt(signed(r));
    out.set(r.id, Number(running));
  }
  return out;
}

// Mirrors of the inline screen formulas (app/(tabs)/people.tsx, reports.tsx, report-detail.tsx, person/[id].tsx).
function peopleTab(all: MockPerson[]) {
  const balances = all.filter((p) => !p.deletedAt).map((p) => ({ ...p, balance: calculateBalance(p.entries) }));
  return {
    balances,
    youllReceive: balances.filter((p) => p.balance > 0).reduce((s, p) => s + p.balance, 0),
    youllPay: balances.filter((p) => p.balance < 0).reduce((s, p) => s + Math.abs(p.balance), 0),
  };
}
function reportsUdhaar(all: MockPerson[]) {
  const people = all.filter((p) => !p.deletedAt);
  const given = people.reduce((sum, p) => sum + p.entries.filter((e) => e.direction === 'gave').reduce((s, e) => s + e.amount, 0), 0);
  const received = people.reduce((sum, p) => sum + p.entries.filter((e) => e.direction === 'received').reduce((s, e) => s + e.amount, 0), 0);
  return { given, received, outstanding: given - received };
}
function reportDetailOutstanding(all: MockPerson[]) {
  return all.filter((p) => !p.deletedAt).reduce((sum, p) => sum + Math.max(0, calculateBalance(p.entries)), 0);
}
function timeline(p: MockPerson) {
  const groups = groupEntries(p.entries, isoDateFor(new Date()), 'en');
  return { groups, rows: groups.flatMap((g) => g.items) };
}

function checkPeople(all: MockPerson[]) {
  expect(all.map((p) => p.id).sort()).toEqual(ref.map((p) => p.id).sort());
  for (const rp of ref) {
    const p = all.find((x) => x.id === rp.id)!;
    expect(p.name).toBe(rp.name);
    expect(!!p.deletedAt).toBe(rp.binned);
    expect(p.entries).toHaveLength(rp.rows.length);
    const balance = calculateBalance(p.entries);
    expect(balance).toBe(refBalance(rp));
    expect(Object.is(balance, -0)).toBe(false);
    expect(isSettled(balance)).toBe(refBalance(rp) === 0);

    const stats = computeStats(p.entries, isoDateFor(new Date()), 'en');
    expect(stats.totalGave).toBe(big(rp.rows.filter((r) => r.dir === 'gave').map((r) => r.amt)));
    expect(stats.totalReceived).toBe(big(rp.rows.filter((r) => r.dir === 'received').map((r) => r.amt)));
    expect(stats.totalGave - stats.totalReceived).toBe(balance);
    expect(stats.count).toBe(rp.rows.length);

    const { groups, rows } = timeline(p);
    const running = refRunning(rp);
    expect(rows).toHaveLength(rp.rows.length);
    for (const row of rows) {
      expect(row.runningBalance).toBe(running.get(row.entry.id));
      const r = rp.rows.find((x) => x.id === row.entry.id)!;
      expect([row.entry.amount, row.entry.direction, row.entry.occurredAt]).toEqual([r.amt, r.dir, r.at]);
    }
    if (rows.length) expect(rows[0].runningBalance).toBe(balance);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1].entry.occurredAt).toBeGreaterThanOrEqual(rows[i].entry.occurredAt);
      const step = rows[i - 1].entry.direction === 'gave' ? rows[i - 1].entry.amount : -rows[i - 1].entry.amount;
      expect(rows[i - 1].runningBalance - rows[i].runningBalance).toBe(step);
    }
    for (let i = 1; i < groups.length; i++) expect(groups[i - 1].key > groups[i].key).toBe(true);
    for (const g of groups) for (const item of g.items) expect(item.entry.date).toBe(g.key);
  }

  const active = ref.filter((p) => !p.binned);
  const tab = peopleTab(all);
  expect(tab.balances).toHaveLength(active.length);
  expect(tab.youllReceive).toBe(big(active.map(refBalance).filter((b) => b > 0)));
  expect(tab.youllPay).toBe(big(active.map(refBalance).filter((b) => b < 0).map((b) => -b)));
  const rep = reportsUdhaar(all);
  expect(rep.given).toBe(big(active.flatMap((p) => p.rows.filter((r) => r.dir === 'gave').map((r) => r.amt))));
  expect(rep.received).toBe(big(active.flatMap((p) => p.rows.filter((r) => r.dir === 'received').map((r) => r.amt))));
  expect(rep.outstanding).toBe(tab.youllReceive - tab.youllPay);
  expect(rep.outstanding).toBe(big(active.map(refBalance)));
  expect(reportDetailOutstanding(all)).toBe(tab.youllReceive);
}

async function checkEverywhere() {
  checkPeople(store().people);
  const raw = await fetchAllPeopleRaw();
  expect(raw).toHaveLength(ref.length);
  expect(await database.get('transactions').query().fetchCount()).toBe(ref.reduce((s, p) => s + p.rows.length, 0));
  usePeopleStore.setState({ people: [], hydrated: false });
  await store().hydrate();
  checkPeople(store().people);
}

async function settleUp(personId: string, at: Date) {
  const balance = calculateBalance(store().people.find((p) => p.id === personId)!.entries);
  expect(balance).not.toBe(0);
  const prefill = Number(String(Math.abs(balance)));
  await entry(personId, balance > 0 ? 'received' : 'gave', typed(paisasToRaw(prefill)), at);
}

async function wipe() {
  await database.write(async () => {
    await database.unsafeResetDatabase();
  });
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2027, 0, 15, 12, 0, 0), doNotFake: [...REAL_TIMERS] });
  await wipe();
  await AsyncStorage.clear();
  useExpensesStore.setState({ expenses: [], hydrated: false });
  usePeopleStore.setState({ people: [], hydrated: false });
  ref = [];
  seq = 0;
  mockPicked = { canceled: true };
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(() => {
  const loki = (database.adapter as any).underlyingAdapter?._driver?.loki;
  loki?.close?.();
});

const jan = (d: number, h = 10, min = 0) => new Date(2027, 0, d, h, min, 0, 0);

describe('e2e udhaar: one person, full history', () => {
  it('give, got, partial settle, settle to exactly zero, over-settle, and back: balance and running column exact after each row', async () => {
    const ali = await addPerson('Ali', '03001234567');
    await checkEverywhere();
    expect(peopleTab(store().people).youllReceive).toBe(0);

    await entry(ali, 'gave', typed('100000'), jan(2));
    await checkEverywhere();
    await entry(ali, 'gave', typed('150000.5'), jan(3));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(25000050);

    await entry(ali, 'received', typed('50000'), jan(4));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(20000050);
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 20000050, youllPay: 0 });

    await settleUp(ali, jan(5));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(0);
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([0, 20000050, 25000050, 10000000]);
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 0, youllPay: 0 });
    expect(reportsUdhaar(store().people)).toEqual({ given: 25000050, received: 25000050, outstanding: 0 });

    await entry(ali, 'received', 1, jan(6));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(-1);
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 0, youllPay: 1 });

    await settleUp(ali, jan(7));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(0);

    await entry(ali, 'gave', typed('200000'), jan(8));
    await entry(ali, 'received', typed('1000000'), jan(9));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(-80000000);
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 0, youllPay: 80000000 });
    expect(reportDetailOutstanding(store().people)).toBe(0);

    await settleUp(ali, jan(10));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(0);
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([
      0, -80000000, 20000000, 0, -1, 0, 20000050, 25000050, 10000000,
    ]);
  });

  it('a backdated entry in the middle of history rewrites every later running balance', async () => {
    const id = await addPerson('Basit');
    await entry(id, 'gave', 10000000, jan(2));
    await entry(id, 'received', 4000000, jan(6));
    await entry(id, 'gave', 100000000, jan(10));
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([106000000, 6000000, 10000000]);
    await entry(id, 'gave', 20000000, jan(4));
    await checkEverywhere();
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([126000000, 26000000, 30000000, 10000000]);
    await entry(id, 'received', 15000000, new Date(2026, 11, 31, 23, 59, 59, 999));
    await checkEverywhere();
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([
      111000000, 11000000, 15000000, -5000000, -15000000,
    ]);
    expect(timeline(store().people[0]).groups.map((g) => g.key)).toEqual([
      '2027-01-10', '2027-01-06', '2027-01-04', '2027-01-02', '2026-12-31',
    ]);
  });

  it('several entries at the same minute keep entry order and a consistent running balance', async () => {
    const id = await addPerson('Tie');
    const at = jan(5, 10, 30);
    await entry(id, 'gave', 10000000, at);
    await entry(id, 'received', 10000000, at);
    await entry(id, 'gave', 15000000, at);
    await entry(id, 'received', 20000000, at);
    await entry(id, 'gave', 5000000, at);
    await checkEverywhere();
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([0, -5000000, 15000000, 0, 10000000]);
    expect(timeline(store().people[0]).rows.map((r) => r.entry.amount)).toEqual([5000000, 20000000, 15000000, 10000000, 10000000]);
  });

  it('a changed or removed row in the middle of history (applied at the database level) recomputes balance, running column and totals', async () => {
    const id = await addPerson('Edit');
    await entry(id, 'gave', 10000000, jan(2));
    const mid = await entry(id, 'gave', 20000000, jan(4));
    const mid2 = await entry(id, 'received', 5000000, jan(6));
    await entry(id, 'gave', 100000000, jan(8));
    await checkEverywhere();

    await database.write(async () => {
      const rec = await database.get<Transaction>('transactions').find(mid);
      await rec.update((t) => {
        t.amount = 15000050;
        t.direction = 'received';
      });
    });
    Object.assign(ref[0].rows.find((r) => r.id === mid)!, { amt: 15000050, dir: 'received' });
    await store().hydrate();
    await checkEverywhere();
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([89999950, -10000050, -5000050, 10000000]);

    await database.write(async () => {
      const rec = await database.get<Transaction>('transactions').find(mid2);
      await rec.destroyPermanently();
    });
    ref[0].rows = ref[0].rows.filter((r) => r.id !== mid2);
    await store().hydrate();
    await checkEverywhere();
    expect(timeline(store().people[0]).rows.map((r) => r.runningBalance)).toEqual([94999950, -5000050, 10000000]);
    expect(peopleTab(store().people).youllReceive).toBe(94999950);
  });

  it('rejects negative, fractional and unsafe amounts and unknown people without changing any balance', async () => {
    const id = await addPerson('Guard');
    await entry(id, 'gave', 10000000, jan(2));
    for (const bad of [-1, -10000000, 0.5, 100.25, NaN, Infinity, 2 ** 53]) {
      await expect(store().addEntry(id, { amount: bad, direction: 'gave', occurredAt: jan(3) })).rejects.toThrow();
    }
    await expect(store().addEntry('missing', { amount: 5, direction: 'gave', occurredAt: jan(3) })).rejects.toThrow();
    await checkEverywhere();
    expect(await database.get('transactions').query().fetchCount()).toBe(1);
  });

  it('1-paisa entries and the largest keypad amount stay exact', async () => {
    const id = await addPerson('Edge');
    await entry(id, 'gave', typed('0.01'), jan(2));
    await entry(id, 'gave', typed('9999999999.99'), jan(3));
    await entry(id, 'received', typed('9999999999.98'), jan(4));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(2);
    await entry(id, 'received', 1, jan(5));
    await entry(id, 'received', 1, jan(6));
    await checkEverywhere();
    expect(calculateBalance(store().people[0].entries)).toBe(0);
    await entry(id, 'gave', 0, jan(7));
    await checkEverywhere();
    expect(timeline(store().people[0]).rows[0].runningBalance).toBe(0);
  });
});

describe('e2e udhaar: several people', () => {
  async function seedFour() {
    const a = await addPerson('Ali', '0300');
    const b = await addPerson('Ali', '0301');
    const c = await addPerson('Sara');
    const d = await addPerson('Zero');
    await entry(a, 'gave', typed('100000'), jan(2));
    await entry(a, 'received', typed('30000.5'), jan(5));
    await entry(b, 'received', typed('200000'), jan(3));
    await entry(b, 'gave', typed('50000'), jan(4));
    await entry(c, 'gave', typed('1000000'), jan(6));
    await entry(c, 'gave', typed('150000'), new Date(2026, 11, 31, 23, 59));
    await entry(c, 'received', typed('150000'), jan(1, 0, 0));
    await entry(d, 'gave', typed('250000.99'), jan(7));
    await entry(d, 'received', typed('250000.99'), jan(8));
    return { a, b, c, d };
  }

  it('same-name people keep separate balances; overall you-gave / you-got / receive / pay totals agree on every screen', async () => {
    const { a, b, c, d } = await seedFour();
    await checkEverywhere();
    const bal = (id: string) => calculateBalance(store().people.find((p) => p.id === id)!.entries);
    expect([bal(a), bal(b), bal(c), bal(d)]).toEqual([6999950, -15000000, 100000000, 0]);
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 106999950, youllPay: 15000000 });
    expect(reportsUdhaar(store().people)).toEqual({
      given: 10000000 + 5000000 + 100000000 + 15000000 + 25000099,
      received: 3000050 + 20000000 + 15000000 + 25000099,
      outstanding: 91999950,
    });
    expect(store().people.filter((p) => p.name === 'Ali')).toHaveLength(2);
  });

  it('moving a person with history to the bin removes them from every total; restore brings back the identical ledger', async () => {
    const { a, b, c } = await seedFour();
    await store().moveToBin(c);
    ref.find((p) => p.id === c)!.binned = true;
    await checkEverywhere();
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 6999950, youllPay: 15000000 });

    await store().moveToBin(b);
    ref.find((p) => p.id === b)!.binned = true;
    await checkEverywhere();
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 6999950, youllPay: 0 });
    expect(reportsUdhaar(store().people).outstanding).toBe(6999950);

    await entry(c, 'received', 50000000, jan(9));
    await checkEverywhere();

    await store().restorePerson(c);
    ref.find((p) => p.id === c)!.binned = false;
    await checkEverywhere();
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 56999950, youllPay: 0 });
    expect(calculateBalance(store().people.find((p) => p.id === a)!.entries)).toBe(6999950);
  });

  it('permanently deleting a person with history removes exactly their rows and leaves every other balance untouched', async () => {
    const { a, b, c, d } = await seedFour();
    await store().permanentlyDelete(c);
    ref = ref.filter((p) => p.id !== c);
    await checkEverywhere();
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 6999950, youllPay: 15000000 });
    expect(await database.get('transactions').query().fetchCount()).toBe(6);

    await store().moveToBin(a);
    ref.find((p) => p.id === a)!.binned = true;
    await store().permanentlyDelete(a);
    ref = ref.filter((p) => p.id !== a);
    await checkEverywhere();
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 0, youllPay: 15000000 });
    expect(store().people.map((p) => p.id).sort()).toEqual([b, d].sort());
    expect(store().people.find((p) => p.id === b)!.name).toBe('Ali');
  });

  it('a binned person is purged with all rows only after the retention window', async () => {
    const { a, c } = await seedFour();
    await store().moveToBin(a);
    ref.find((p) => p.id === a)!.binned = true;
    jest.setSystemTime(Date.now() + (BIN_RETENTION_DAYS - 1) * DAY);
    await store().purgeExpiredBinItems();
    await checkEverywhere();
    jest.setSystemTime(Date.now() + 2 * DAY);
    await store().purgeExpiredBinItems();
    ref = ref.filter((p) => p.id !== a);
    await checkEverywhere();
    expect(calculateBalance(store().people.find((p) => p.id === c)!.entries)).toBe(100000000);
    expect(await database.get('transactions').query().fetchCount()).toBe(7);
  });

  it('udhaar of any size never changes expense totals, and expenses never change udhaar totals', async () => {
    const exp = useExpensesStore.getState();
    await exp.addExpense({ note: 'Rent', category: 'Rent', amount: -20000000, occurredAt: jan(3), source: 'manual' });
    const expenseTotal = () => {
      const live = useExpensesStore.getState().expenses.filter((e) => !e.deletedAt && isInMonth(e.date));
      return groupCategoryTotals(live).reduce((s, g) => s + g.total, 0);
    };
    expect(expenseTotal()).toBe(20000000);
    const { c } = await seedFour();
    await useExpensesStore.getState().hydrate();
    expect(expenseTotal()).toBe(20000000);
    expect(useExpensesStore.getState().expenses).toHaveLength(1);
    await exp.addExpense({ note: 'Food', category: 'Food', amount: -100000000, occurredAt: jan(4), source: 'manual' });
    await store().permanentlyDelete(c);
    ref = ref.filter((p) => p.id !== c);
    await checkEverywhere();
    await useExpensesStore.getState().hydrate();
    expect(expenseTotal()).toBe(120000000);
    expect(peopleTab(store().people)).toMatchObject({ youllReceive: 6999950, youllPay: 15000000 });
  });

  it('backup export -> import reproduces every balance, running column and overall total, including same-name and binned people', async () => {
    const { a, d } = await seedFour();
    await entry(a, 'gave', 1, jan(5, 10, 0));
    await store().moveToBin(d);
    ref.find((p) => p.id === d)!.binned = true;
    await useExpensesStore.getState().addExpense({ note: 'Rent', category: 'Rent', amount: -20000000, occurredAt: jan(3), source: 'manual' });
    await checkEverywhere();

    const snapshot = (all: MockPerson[]) => ({
      people: all
        .map((p) =>
          JSON.stringify({
            name: p.name,
            phone: p.phone,
            deletedAt: p.deletedAt,
            balance: calculateBalance(p.entries),
            rows: timeline(p).rows.map((r) => [r.entry.amount, r.entry.direction, r.entry.occurredAt, r.entry.note, r.runningBalance]),
          }),
        )
        .sort(),
      tab: (({ youllReceive, youllPay }) => ({ youllReceive, youllPay }))(peopleTab(all)),
      reports: reportsUdhaar(all),
      detail: reportDetailOutstanding(all),
    });
    const before = snapshot(store().people);
    const payload = await createBackupPayload();
    const text = JSON.stringify(payload, null, 2);

    await wipe();
    usePeopleStore.setState({ people: [], hydrated: false });
    const stale = await store().addPerson('Stale');
    await store().addEntry(stale, { amount: 999, direction: 'gave', occurredAt: jan(1) });

    mockPicked = { canceled: false, result: { text: async () => text } };
    expect(await importBackup()).toBe('restored');
    expect(snapshot(store().people)).toEqual(before);
    expect(store().people.some((p) => p.name === 'Stale')).toBe(false);
    expect(await database.get('transactions').query().fetchCount()).toBe(ref.reduce((s, p) => s + p.rows.length, 0));
    expect(useExpensesStore.getState().expenses.map((e) => e.amount)).toEqual([-20000000]);

    const again = await createBackupPayload();
    const canon = (rows: RawPersonRecord[]) =>
      rows.map((r) => JSON.stringify({ ...r, entries: r.entries.map((e) => JSON.stringify(e)).sort() })).sort();
    expect(canon(again.people)).toEqual(canon(payload.people));
  });
});

describe('e2e udhaar: large history', () => {
  it('1200 rows for one person plus 60 other people stay exact and responsive', async () => {
    let seed = 987654321;
    const rnd = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return seed % n;
    };
    const base = Date.UTC(2026, 0, 1);
    const raws: RawPersonRecord[] = [];
    const model: { name: string; rows: { dir: 'gave' | 'received'; amt: number; at: number; created: number }[] }[] = [];
    for (let p = 0; p < 61; p++) {
      const count = p === 0 ? 1200 : 1 + rnd(8);
      const rows = [];
      for (let i = 0; i < count; i++) {
        const amt = i % 40 === 0 ? 100000000 : i % 9 === 0 ? 10000000 + rnd(15000000) : 1 + rnd(900000);
        rows.push({
          dir: rnd(2) ? ('gave' as const) : ('received' as const),
          amt,
          at: base + rnd(380) * DAY + rnd(1440) * 60000,
          created: base + (p * 2000 + i) * 1000,
        });
      }
      model.push({ name: p % 10 === 0 ? 'Ali' : `P${p}`, rows });
      raws.push({
        name: model[p].name,
        phone: String(p),
        createdAt: new Date(base + p).toISOString(),
        entries: rows.map((r) => ({
          amount: r.amt,
          direction: r.dir,
          occurredAt: new Date(r.at).toISOString(),
          createdAt: new Date(r.created).toISOString(),
        })),
      });
    }
    const t0 = performance.now();
    await replaceAllPeople(raws);
    await store().hydrate();
    const hydrateMs = performance.now() - t0;
    expect(store().people).toHaveLength(61);

    let receive = 0n;
    let pay = 0n;
    for (let p = 0; p < 61; p++) {
      const person = store().people.find((x) => x.phone === String(p))!;
      const expected = model[p].rows.reduce((s, r) => s + BigInt(r.dir === 'gave' ? r.amt : -r.amt), 0n);
      expect(calculateBalance(person.entries)).toBe(Number(expected));
      if (expected > 0n) receive += expected;
      else pay -= expected;
      const ordered = [...model[p].rows].sort((x, y) => x.at - y.at || x.created - y.created);
      let running = 0n;
      const expectedRunning = ordered.map((r) => Number((running += BigInt(r.dir === 'gave' ? r.amt : -r.amt))));
      const t = performance.now();
      const rows = timeline(person).rows;
      if (p === 0) expect(performance.now() - t).toBeLessThan(500);
      expect(rows.map((r) => r.runningBalance).reverse()).toEqual(expectedRunning);
    }
    const tab = peopleTab(store().people);
    expect(tab.youllReceive).toBe(Number(receive));
    expect(tab.youllPay).toBe(Number(pay));
    expect(reportsUdhaar(store().people).outstanding).toBe(Number(receive - pay));
    expect(hydrateMs).toBeLessThan(8000);

    const one = store().people.find((x) => x.phone === '0')!;
    const t1 = performance.now();
    await store().addEntry(one.id, { amount: 12345, direction: 'gave', occurredAt: new Date(base + 400 * DAY) });
    expect(performance.now() - t1).toBeLessThan(3000);
    const after = store().people.find((x) => x.phone === '0')!;
    expect(after.entries).toHaveLength(1201);
    expect(calculateBalance(after.entries)).toBe(calculateBalance(one.entries) + 12345);
    expect(timeline(after).rows[0].runningBalance).toBe(calculateBalance(after.entries));
  }, 120000);
});
