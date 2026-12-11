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
import { groupEntries } from '../components/people/personStats';
import { MockExpense } from '../data/mockExpenses';
import { createBackupPayload, importBackup } from '../lib/backup';
import { calculateBalance } from '../lib/balance';
import { groupCategoryTotals } from '../lib/categories';
import { expensesToCsv } from '../lib/csvExport';
import { dateFromIso, isoDateFor } from '../lib/dateGroup';
import { daysForAverage, isInMonth } from '../lib/monthFilter';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';

// The jest sandbox copies process.env, so the zone has to be changed on the host process.
const hostProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const originalTz = hostProcess.env.TZ;
function setZone(tz: string) {
  hostProcess.env.TZ = tz;
}

const REAL_TIMERS = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
  'setTimeout', 'clearTimeout',
] as const;
const setNow = (d: Date) => jest.useFakeTimers({ now: d, doNotFake: [...REAL_TIMERS] });

const ZONES: [string, number][] = [
  ['UTC', 0],
  ['Asia/Karachi', -300],
  ['Asia/Kathmandu', -345],
  ['America/Los_Angeles', 480],
  ['America/St_Johns', 210],
  ['Pacific/Kiritimati', -840],
  ['Pacific/Pago_Pago', 660],
  ['Australia/Lord_Howe', -660],
  ['America/Havana', 300],
  ['America/Santiago', 180],
];

const exp = () => useExpensesStore.getState();
const ppl = () => usePeopleStore.getState();
const live = (all: MockExpense[]) => all.filter((e) => !e.deletedAt);
const monthTotal = (all: MockExpense[], offset = 0) =>
  groupCategoryTotals(live(all).filter((e) => isInMonth(e.date, offset))).reduce((s, g) => s + g.total, 0);
const todayTotal = (all: MockExpense[]) =>
  live(all).filter((e) => e.date === isoDateFor(new Date())).reduce((s, e) => s + Math.abs(e.amount), 0);
const allTotal = (all: MockExpense[]) => live(all).reduce((s, e) => s + Math.abs(e.amount), 0);

async function addExpense(paisas: number, at: Date) {
  return exp().addExpense({ note: 'n', category: 'Food', amount: -paisas, occurredAt: at, source: 'manual' });
}
async function rehydrate() {
  useExpensesStore.setState({ expenses: [], hydrated: false });
  usePeopleStore.setState({ people: [], hydrated: false });
  await exp().hydrate();
  await ppl().hydrate();
}
async function wipe() {
  await database.write(async () => {
    await database.unsafeResetDatabase();
  });
}

beforeEach(async () => {
  await wipe();
  await AsyncStorage.clear();
  useExpensesStore.setState({ expenses: [], hydrated: false });
  usePeopleStore.setState({ people: [], hydrated: false });
  mockPicked = { canceled: true };
});
afterEach(() => {
  jest.useRealTimers();
  if (originalTz === undefined) delete hostProcess.env.TZ;
  else hostProcess.env.TZ = originalTz;
});
afterAll(() => {
  const loki = (database.adapter as any).underlyingAdapter?._driver?.loki;
  loki?.close?.();
});

describe.each(ZONES)('e2e timezones: %s', (zone, januaryOffset) => {
  beforeEach(() => {
    setZone(zone);
    expect(new Date(2027, 0, 15, 12).getTimezoneOffset()).toBe(januaryOffset);
  });

  it('31 Dec / 1 Jan, month ends and leap day are attributed by the local calendar', async () => {
    setNow(new Date(2027, 0, 15, 12, 0, 0));
    await addExpense(10000000, new Date(2026, 11, 31, 23, 59, 59, 999));
    await addExpense(20000000, new Date(2027, 0, 1, 0, 0, 0, 0));
    await addExpense(40000000, new Date(2027, 0, 31, 23, 59, 59, 999));
    await addExpense(80000000, new Date(2027, 1, 1, 0, 0, 0, 0));
    await addExpense(100000000, new Date(2026, 11, 1, 0, 0, 0, 0));
    await addExpense(1, new Date(2026, 10, 30, 23, 59, 59, 999));
    for (const pass of [0, 1]) {
      const all = exp().expenses;
      expect(all.map((e) => e.date).sort()).toEqual(['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01', '2027-01-31', '2027-02-01']);
      expect(monthTotal(all, 0)).toBe(60000000);
      expect(monthTotal(all, 1)).toBe(110000000);
      expect(monthTotal(all, 2)).toBe(1);
      expect(allTotal(all)).toBe(250000001);
      if (pass === 0) await rehydrate();
    }

    setNow(new Date(2028, 2, 1, 0, 0, 0, 0));
    await addExpense(15000050, new Date(2028, 1, 29, 23, 59, 59, 999));
    await addExpense(25000099, new Date(2028, 2, 1, 0, 0, 0, 0));
    await rehydrate();
    expect(monthTotal(exp().expenses, 0)).toBe(25000099);
    expect(monthTotal(exp().expenses, 1)).toBe(15000050);
    expect(todayTotal(exp().expenses)).toBe(25000099);
    expect(daysForAverage(1)).toBe(29);
    expect(exp().expenses.some((e) => e.date === '2028-02-29')).toBe(true);
  });

  it('"today" and "this month" flip exactly at local midnight', async () => {
    setNow(new Date(2026, 11, 31, 23, 59, 59, 999));
    await addExpense(10000000, new Date(2026, 11, 31, 0, 0, 0, 0));
    await addExpense(20000000, new Date(2026, 11, 31, 23, 59, 59, 999));
    await rehydrate();
    expect(todayTotal(exp().expenses)).toBe(30000000);
    expect(monthTotal(exp().expenses, 0)).toBe(30000000);
    jest.setSystemTime(Date.now() + 1);
    expect(isoDateFor(new Date())).toBe('2027-01-01');
    expect(todayTotal(exp().expenses)).toBe(0);
    expect(monthTotal(exp().expenses, 0)).toBe(0);
    expect(monthTotal(exp().expenses, 1)).toBe(30000000);
  });

  it('every calendar day of 2026-2028 round-trips through the date helpers, including DST days', () => {
    for (let y = 2026; y <= 2028; y++) {
      for (let m = 0; m < 12; m++) {
        const days = new Date(y, m + 1, 0).getDate();
        for (let d = 1; d <= days; d++) {
          const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const parsed = dateFromIso(iso)!;
          if (isoDateFor(parsed) !== iso) throw new Error(`${zone}: ${iso} -> ${isoDateFor(parsed)}`);
          for (const h of [0, 1, 2, 3, 12, 23]) {
            const at = new Date(y, m, d, h, 30);
            const got = isoDateFor(at);
            if (got !== iso) throw new Error(`${zone}: ${iso} ${h}:30 -> ${got}`);
          }
        }
      }
    }
  });

  it('udhaar rows group under their local day and the balance is unaffected by the zone', async () => {
    setNow(new Date(2027, 0, 15, 12, 0, 0));
    const id = await ppl().addPerson('Ali');
    await ppl().addEntry(id, { amount: 100000000, direction: 'gave', occurredAt: new Date(2026, 11, 31, 23, 59, 59, 999) });
    await ppl().addEntry(id, { amount: 25000050, direction: 'received', occurredAt: new Date(2027, 0, 1, 0, 0, 0, 0) });
    await rehydrate();
    const p = ppl().people[0];
    expect(calculateBalance(p.entries)).toBe(74999950);
    const groups = groupEntries(p.entries, isoDateFor(new Date()), 'en');
    expect(groups.map((g) => g.key)).toEqual(['2027-01-01', '2026-12-31']);
    expect(groups.flatMap((g) => g.items).map((i) => i.runningBalance)).toEqual([74999950, 100000000]);
  });
});

describe('e2e timezones: daylight saving', () => {
  it('rows on the spring-forward and fall-back days stay on that day (America/Los_Angeles)', async () => {
    setZone('America/Los_Angeles');
    setNow(new Date(2027, 2, 20, 12));
    await addExpense(10000000, new Date(2027, 2, 14, 0, 30));
    await addExpense(20000000, new Date(2027, 2, 14, 2, 30));
    await addExpense(40000000, new Date(2027, 2, 14, 23, 59, 59, 999));
    await addExpense(80000000, new Date(2026, 10, 1, 1, 30));
    await addExpense(160000000, new Date(2026, 10, 1, 23, 59, 59, 999));
    await rehydrate();
    const all = exp().expenses;
    expect(all.filter((e) => e.date === '2027-03-14')).toHaveLength(3);
    expect(all.filter((e) => e.date === '2026-11-01')).toHaveLength(2);
    expect(monthTotal(all, 0)).toBe(70000000);
    expect(monthTotal(all, 4)).toBe(240000000);
  });

  it('a zone whose clocks skip local midnight still puts the row on the chosen day (America/Havana, America/Santiago)', async () => {
    for (const zone of ['America/Havana', 'America/Santiago']) {
      setZone(zone);
      for (let m = 0; m < 12; m++) {
        for (let d = 1; d <= new Date(2027, m + 1, 0).getDate(); d++) {
          const at = new Date(2027, m, d, 0, 0, 0, 0);
          expect(at.getDate()).toBe(d);
          expect(isInMonthOf(isoDateFor(at), 2027, m)).toBe(true);
        }
      }
    }
  });
});

function isInMonthOf(iso: string, y: number, m: number) {
  const [yy, mm] = iso.split('-').map(Number);
  return yy === y && mm === m + 1;
}

describe('e2e timezones: moving between zones', () => {
  it('amounts and grand totals never change; a row near midnight follows the device calendar', async () => {
    setZone('Asia/Karachi');
    setNow(new Date(2027, 0, 15, 12));
    await addExpense(10000000, new Date(2027, 0, 1, 0, 30));
    await addExpense(20000000, new Date(2027, 0, 10, 12, 0));
    await addExpense(15000050, new Date(2026, 11, 31, 23, 30));
    const p = await ppl().addPerson('Ali');
    await ppl().addEntry(p, { amount: 100000000, direction: 'gave', occurredAt: new Date(2027, 0, 1, 0, 30) });
    await ppl().addEntry(p, { amount: 30000000, direction: 'received', occurredAt: new Date(2027, 0, 2, 9, 0) });
    await rehydrate();
    expect(monthTotal(exp().expenses, 0)).toBe(30000000);
    expect(monthTotal(exp().expenses, 1)).toBe(15000050);
    const csvKarachi = expensesToCsv(exp().expenses).split('\n').slice(1).map((l) => l.split(',')[4]).sort();
    const backup = JSON.stringify(await createBackupPayload());

    setZone('America/Los_Angeles');
    await rehydrate();
    expect(allTotal(exp().expenses)).toBe(45000050);
    expect(monthTotal(exp().expenses, 0) + monthTotal(exp().expenses, 1)).toBe(45000050);
    expect(monthTotal(exp().expenses, 0)).toBe(20000000);
    expect(monthTotal(exp().expenses, 1)).toBe(25000050);
    expect(calculateBalance(ppl().people[0].entries)).toBe(70000000);
    expect(expensesToCsv(exp().expenses).split('\n').slice(1).map((l) => l.split(',')[4]).sort()).toEqual(csvKarachi);

    setZone('Pacific/Kiritimati');
    await wipe();
    mockPicked = { canceled: false, result: { text: async () => backup } };
    expect(await importBackup()).toBe('restored');
    expect(allTotal(exp().expenses)).toBe(45000050);
    expect(exp().expenses.map((e) => e.amount).sort((a, b) => a - b)).toEqual([-20000000, -15000050, -10000000]);
    expect(calculateBalance(ppl().people[0].entries)).toBe(70000000);
    expect(groupEntries(ppl().people[0].entries, isoDateFor(new Date()), 'en').flatMap((g) => g.items).map((i) => i.runningBalance)).toEqual([70000000, 100000000]);

    setZone('Asia/Karachi');
    await rehydrate();
    expect(monthTotal(exp().expenses, 0)).toBe(30000000);
    expect(monthTotal(exp().expenses, 1)).toBe(15000050);
    expect(JSON.parse(JSON.stringify(await createBackupPayload())).expenses.map((e: { occurredAt: string }) => e.occurredAt).sort()).toEqual(
      JSON.parse(backup).expenses.map((e: { occurredAt: string }) => e.occurredAt).sort(),
    );
  });
});
