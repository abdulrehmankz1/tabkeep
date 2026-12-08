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
import { sharePercents } from '../components/reports/format';
import { MockExpense } from '../data/mockExpenses';
import { fetchAllExpenses, fetchAllExpensesRaw, RawExpenseRecord, replaceAllExpenses } from '../db/repositories/expenses';
import { createEntry, createPerson } from '../db/repositories/people';
import { resolveAmount } from '../lib/amountExpression';
import { createBackupPayload, importBackup } from '../lib/backup';
import { isValidBackupPayload } from '../lib/backupPayload';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { groupCategoryTotals } from '../lib/categories';
import { expensesToCsv } from '../lib/csvExport';
import { isoDateFor } from '../lib/dateGroup';
import { daysForAverage, isInMonth } from '../lib/monthFilter';
import { spendTrend } from '../lib/trend';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';

const DAY = 86400000;
const REAL_TIMERS = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
  'setTimeout', 'clearTimeout',
] as const;

function setNow(d: Date) {
  jest.useFakeTimers({ now: d, doNotFake: [...REAL_TIMERS] });
}
function tick(ms = 1) {
  jest.setSystemTime(Date.now() + ms);
}

async function wipe() {
  await database.write(async () => {
    await database.unsafeResetDatabase();
  });
}

const store = () => useExpensesStore.getState();
const pad = (n: number) => String(n).padStart(2, '0');

function typed(raw: string): number {
  const r = resolveAmount(raw);
  if (!r.ok) throw new Error(`keypad rejected ${raw}`);
  return r.paisas;
}

interface Ref {
  id: string;
  paisas: number;
  cat: string;
  y: number;
  m: number;
  d: number;
  binned: boolean;
}
let ref: Ref[] = [];

async function add(paisas: number, cat: string, at: Date, note = cat): Promise<string> {
  tick();
  const id = await store().addExpense({ note, category: cat, amount: -paisas, occurredAt: at, source: 'manual' });
  ref.push({ id, paisas, cat, y: at.getFullYear(), m: at.getMonth() + 1, d: at.getDate(), binned: false });
  return id;
}

const big = (xs: number[]) => Number(xs.reduce((s, x) => s + BigInt(x), 0n));
const refLive = () => ref.filter((r) => !r.binned);
function refMonth(offset: number): Ref[] {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1 - offset;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  return refLive().filter((r) => r.y === y && r.m === m);
}
const refTotal = (rows: Ref[]) => big(rows.map((r) => r.paisas));

function csvAmountToPaisas(field: string): number {
  const m = /^(-?)(\d+)\.(\d{2})$/.exec(field);
  if (!m) throw new Error(`bad csv amount ${field}`);
  const v = Number(BigInt(m[2]) * 100n + BigInt(m[3]));
  return m[1] ? -v : v;
}

// Mirrors of the inline screen formulas (app/(tabs)/index.tsx, reports.tsx, report-detail.tsx, expense-list.tsx, history.tsx).
const liveOf = (all: MockExpense[]) => all.filter((e) => !e.deletedAt);
function homeView(all: MockExpense[]) {
  const expenses = liveOf(all);
  const groups = groupCategoryTotals(expenses.filter((e) => isInMonth(e.date)));
  const todayKey = isoDateFor(new Date());
  return {
    groups,
    percents: sharePercents(groups.map((g) => g.total)),
    monthTotal: groups.reduce((s, c) => s + c.total, 0),
    todayTotal: expenses.filter((e) => e.date === todayKey).reduce((s, e) => s + Math.abs(e.amount), 0),
    recent: [...expenses]
      .sort((a, b) => b.date.localeCompare(a.date) || (b.occurredAt ?? 0) - (a.occurredAt ?? 0))
      .slice(0, 4),
  };
}
function reportsView(all: MockExpense[], offset: number) {
  const expenses = liveOf(all);
  const thisMonth = expenses.filter((e) => isInMonth(e.date, offset));
  const lastMonth = expenses.filter((e) => isInMonth(e.date, offset + 1));
  const groups = groupCategoryTotals(thisMonth);
  const monthTotal = groups.reduce((s, c) => s + c.total, 0);
  const dayTotals = new Map<string, number>();
  for (const e of thisMonth) dayTotals.set(e.date, (dayTotals.get(e.date) ?? 0) + Math.abs(e.amount));
  const counts = new Map<string, number>();
  for (const e of thisMonth) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  const biggest = thisMonth.reduce<MockExpense | null>(
    (max, e) => (!max || Math.abs(e.amount) > Math.abs(max.amount) ? e : max),
    null,
  );
  return {
    thisMonth,
    groups,
    monthTotal,
    percents: sharePercents(groups.map((g) => g.total)),
    lastMonthTotal: lastMonth.reduce((s, e) => s + Math.abs(e.amount), 0),
    dayTotals,
    counts,
    biggest,
    dailyAverage: Math.round(monthTotal / Math.max(1, daysForAverage(offset))),
  };
}
function categoryListView(all: MockExpense[], category: string, offset: number) {
  const matched = all.filter((e) => !e.deletedAt && e.category === category && isInMonth(e.date, offset));
  return {
    total: matched.reduce((s, e) => s + Math.abs(e.amount), 0),
    count: matched.length,
    contextTotal: all.filter((e) => !e.deletedAt && isInMonth(e.date, offset)).reduce((s, e) => s + Math.abs(e.amount), 0),
  };
}
function dayListView(all: MockExpense[], date: string) {
  const matched = all.filter((e) => !e.deletedAt && e.date === date);
  return {
    total: matched.reduce((s, e) => s + Math.abs(e.amount), 0),
    contextTotal: all
      .filter((e) => !e.deletedAt && e.date.slice(0, 7) === date.slice(0, 7))
      .reduce((s, e) => s + Math.abs(e.amount), 0),
  };
}
function historyTotal(all: MockExpense[], offset: number) {
  return all.filter((e) => !e.deletedAt && isInMonth(e.date, offset)).reduce((s, e) => s + Math.abs(e.amount), 0);
}

function expectShares(totals: number[], percents: number[]) {
  const sum = big(totals);
  if (sum === 0) {
    expect(percents.every((p) => p === 0)).toBe(true);
    return;
  }
  expect(percents.reduce((a, b) => a + b, 0)).toBe(100);
  percents.forEach((p, i) => {
    expect(Number.isInteger(p)).toBe(true);
    // exact share in 1/sum units, compared with integers only
    const lower = BigInt(p - 1) * BigInt(sum);
    const upper = BigInt(p + 1) * BigInt(sum);
    const exact = BigInt(totals[i]) * 100n;
    expect(exact > lower && exact < upper).toBe(true);
    if (i > 0) expect(percents[i - 1]).toBeGreaterThanOrEqual(p);
  });
}

function checkViews(all: MockExpense[], offsets: number[]) {
  const home = homeView(all);
  expect(home.monthTotal).toBe(refTotal(refMonth(0)));
  expectShares(home.groups.map((g) => g.total), home.percents);
  const now = new Date();
  expect(home.todayTotal).toBe(
    refTotal(refLive().filter((r) => r.y === now.getFullYear() && r.m === now.getMonth() + 1 && r.d === now.getDate())),
  );

  for (const offset of offsets) {
    const rows = refMonth(offset);
    const expected = refTotal(rows);
    const rep = reportsView(all, offset);
    expect(rep.monthTotal).toBe(expected);
    expect(rep.thisMonth).toHaveLength(rows.length);
    expect(rep.lastMonthTotal).toBe(refTotal(refMonth(offset + 1)));
    expect(reportsView(all, offset + 1).monthTotal).toBe(rep.lastMonthTotal);
    expect(historyTotal(all, offset)).toBe(expected);
    expectShares(rep.groups.map((g) => g.total), rep.percents);

    const cats = [...new Set(rows.map((r) => r.cat))];
    expect(rep.groups.map((g) => g.name).sort()).toEqual([...cats].sort());
    let catSum = 0;
    for (const g of rep.groups) {
      const catRows = rows.filter((r) => r.cat === g.name);
      expect(g.total).toBe(refTotal(catRows));
      expect(rep.counts.get(g.name)).toBe(catRows.length);
      const list = categoryListView(all, g.name, offset);
      expect(list.total).toBe(g.total);
      expect(list.count).toBe(catRows.length);
      expect(list.contextTotal).toBe(expected);
      catSum += g.total;
    }
    expect(catSum).toBe(expected);
    for (let i = 1; i < rep.groups.length; i++) {
      expect(rep.groups[i - 1].total).toBeGreaterThanOrEqual(rep.groups[i].total);
    }

    let daySum = 0;
    for (const [date, total] of rep.dayTotals) {
      const [y, m, d] = date.split('-').map(Number);
      expect(total).toBe(refTotal(rows.filter((r) => r.y === y && r.m === m && r.d === d)));
      const day = dayListView(all, date);
      expect(day.total).toBe(total);
      expect(day.contextTotal).toBe(expected);
      daySum += total;
    }
    expect(daySum).toBe(expected);
    expect(rep.dayTotals.size).toBe(new Set(rows.map((r) => `${r.y}-${r.m}-${r.d}`)).size);
    if (rows.length) expect(Math.abs(rep.biggest!.amount)).toBe(Math.max(...rows.map((r) => r.paisas)));
    else expect(rep.biggest).toBeNull();
    expect(Number.isInteger(rep.dailyAverage)).toBe(true);
    if (offset === 0) expect(home.monthTotal).toBe(rep.monthTotal);
    if (offset === 0) expect(home.groups).toEqual(rep.groups);
    if (offset === 0) expect(home.percents).toEqual(rep.percents);
  }

  const csv = expensesToCsv(all).split('\n');
  expect(csv[0]).toBe('Date,Time,Note,Category,Amount,Source');
  const csvRows = csv.slice(1).map((l) => l.split(','));
  expect(csvRows).toHaveLength(refLive().length);
  expect(big(csvRows.map((r) => csvAmountToPaisas(r[4]))) + refTotal(refLive())).toBe(0);
  const liveById = new Map(liveOf(all).map((e) => [e.id, e]));
  for (const r of refLive()) {
    const e = liveById.get(r.id)!;
    expect(e.amount === 0 ? 0 : e.amount).toBe(r.paisas === 0 ? 0 : -r.paisas);
    expect(e.category).toBe(r.cat);
    expect(e.date).toBe(`${r.y}-${pad(r.m)}-${pad(r.d)}`);
  }
  expect(liveById.size).toBe(refLive().length);
  expect(all.filter((e) => e.deletedAt).length).toBe(ref.filter((r) => r.binned).length);
}

async function checkEverywhere(offsets = [0, 1, 2]) {
  checkViews(store().expenses, offsets);
  const raw = await fetchAllExpensesRaw();
  expect(raw).toHaveLength(ref.length);
  expect(big(raw.map((r) => r.amount)) + refTotal(ref)).toBe(0);
  useExpensesStore.setState({ expenses: [], hydrated: false });
  await store().hydrate();
  expect(store().hydrated).toBe(true);
  checkViews(store().expenses, offsets);
}

beforeEach(async () => {
  setNow(new Date(2027, 0, 15, 12, 0, 0));
  await wipe();
  await AsyncStorage.clear();
  useExpensesStore.setState({ expenses: [], hydrated: false });
  usePeopleStore.setState({ people: [], hydrated: false });
  ref = [];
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

describe('e2e expenses: lifecycle with large amounts', () => {
  it('add -> edit -> bin -> restore -> permanent delete keeps every total exact at each step', async () => {
    const jan = (d: number, h = 10) => new Date(2027, 0, d, h, 0, 0);
    const a100k = await add(typed('100000'), 'Food', jan(2));
    await checkEverywhere();
    const a150k = await add(typed('150000.5'), 'Rent', jan(3));
    const a200k = await add(typed('200000'), 'Food', jan(3, 18));
    const a250k = await add(typed('250000.99'), 'Bills', jan(10));
    const a1m = await add(typed('1000000'), 'Rent', jan(15, 9));
    await add(typed('0.01'), 'Other', jan(15, 11));
    await add(typed('9999999999.99'), 'Transport', new Date(2026, 11, 20, 8));
    await add(typed('300000'), 'Food', new Date(2026, 10, 5, 8));
    expect(ref.map((r) => r.paisas)).toEqual([10000000, 15000050, 20000000, 25000099, 100000000, 1, 999999999999, 30000000]);
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(10000000 + 15000050 + 20000000 + 25000099 + 100000000 + 1);
    expect(homeView(store().expenses).todayTotal).toBe(100000001);

    tick();
    await store().updateExpense(a100k, { note: 'Food', category: 'Food', amount: -typed('175000.25'), occurredAt: jan(2) });
    ref.find((r) => r.id === a100k)!.paisas = 17500025;
    await checkEverywhere();

    await store().updateExpense(a200k, { note: 'moved', category: 'Bills', amount: -20000000, occurredAt: jan(3, 18) });
    ref.find((r) => r.id === a200k)!.cat = 'Bills';
    await checkEverywhere();

    await store().updateExpense(a150k, { note: 'Rent', category: 'Rent', amount: -15000050, occurredAt: new Date(2026, 11, 31, 23, 59, 59, 999) });
    Object.assign(ref.find((r) => r.id === a150k)!, { y: 2026, m: 12, d: 31 });
    await checkEverywhere();

    tick();
    await store().moveToBin(a1m);
    ref.find((r) => r.id === a1m)!.binned = true;
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(17500025 + 20000000 + 25000099 + 1);

    await store().moveToBin(a250k);
    ref.find((r) => r.id === a250k)!.binned = true;
    await checkEverywhere();

    await store().restoreExpense(a1m);
    ref.find((r) => r.id === a1m)!.binned = false;
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(17500025 + 20000000 + 100000000 + 1);

    await store().permanentlyDelete(a250k);
    ref = ref.filter((r) => r.id !== a250k);
    await checkEverywhere();

    await store().permanentlyDelete(a1m);
    ref = ref.filter((r) => r.id !== a1m);
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(17500025 + 20000000 + 1);
    expect(reportsView(store().expenses, 1).monthTotal).toBe(999999999999 + 15000050);
    expect(reportsView(store().expenses, 2).monthTotal).toBe(30000000);
  });

  it('editing an expense while it sits in the bin keeps it out of totals, and restore shows the edited value', async () => {
    const id = await add(20000000, 'Food', new Date(2027, 0, 5, 10));
    await add(10000000, 'Food', new Date(2027, 0, 6, 10));
    await store().moveToBin(id);
    ref[0].binned = true;
    await store().updateExpense(id, { note: 'x', category: 'Rent', amount: -100000000, occurredAt: new Date(2027, 0, 7, 10) });
    Object.assign(ref[0], { paisas: 100000000, cat: 'Rent', d: 7 });
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(10000000);
    await store().restoreExpense(id);
    ref[0].binned = false;
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(110000000);
  });

  it('binned rows are purged only after the retention window and never return to totals', async () => {
    const keep = await add(10000000, 'Food', new Date(2027, 0, 5, 10));
    const gone = await add(20000000, 'Food', new Date(2027, 0, 6, 10));
    await store().moveToBin(gone);
    ref[1].binned = true;
    jest.setSystemTime(Date.now() + (BIN_RETENTION_DAYS - 1) * DAY);
    await checkEverywhere([0, 1, 2, 3]);
    jest.setSystemTime(Date.now() + 2 * DAY);
    await store().purgeExpiredBinItems();
    ref = ref.filter((r) => r.id !== gone);
    await checkEverywhere([0, 1, 2, 3]);
    expect(store().expenses.map((e) => e.id)).toEqual([keep]);
    expect(reportsView(store().expenses, 2).monthTotal).toBe(10000000);
  });

  it('rejects amounts that would corrupt totals and leaves the totals untouched', async () => {
    const id = await add(10000000, 'Food', new Date(2027, 0, 5, 10));
    for (const bad of [0.5, -100.25, NaN, Infinity, -Infinity, 2 ** 53, -(2 ** 53)]) {
      await expect(
        store().addExpense({ note: 'x', category: 'Food', amount: bad, occurredAt: new Date(), source: 'manual' }),
      ).rejects.toThrow();
      await expect(
        store().updateExpense(id, { note: 'x', category: 'Food', amount: bad, occurredAt: new Date() }),
      ).rejects.toThrow();
    }
    await checkEverywhere();
  });

  it('zero and 1-paisa amounts are stored exactly and never distort totals or percentages', async () => {
    await add(0, 'Other', new Date(2027, 0, 5, 10));
    await checkEverywhere();
    expect(homeView(store().expenses).percents).toEqual([0]);
    await add(1, 'Food', new Date(2027, 0, 5, 11));
    await checkEverywhere();
    expect(homeView(store().expenses).percents).toEqual([100, 0]);
    await add(1, 'Rent', new Date(2027, 0, 6, 11));
    await add(1, 'Bills', new Date(2027, 0, 7, 11));
    await checkEverywhere();
    const home = homeView(store().expenses);
    expect(home.monthTotal).toBe(3);
    expect([...home.percents].sort((a, b) => b - a)).toEqual([34, 33, 33, 0]);
    await add(100000000, 'Rent', new Date(2027, 0, 8, 11));
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(100000003);
    expect(homeView(store().expenses).percents.reduce((a, b) => a + b, 0)).toBe(100);
    const csv = expensesToCsv(store().expenses).split('\n').slice(1).map((l) => l.split(',')[4]).sort();
    expect(csv).toEqual(['-0.01', '-0.01', '-0.01', '-1000000.00', '0.00']);
  });

  it('a store hydrate after a category rename keeps the month total and merges category totals', async () => {
    await add(10000000, 'Gym', new Date(2027, 0, 5, 10));
    await add(15000000, 'Food', new Date(2027, 0, 5, 11));
    const binned = await add(20000000, 'Gym', new Date(2027, 0, 6, 10));
    await store().moveToBin(binned);
    ref[2].binned = true;
    await store().renameCategory('Gym', 'Food');
    ref.forEach((r) => (r.cat = 'Food'));
    await checkEverywhere();
    expect(homeView(store().expenses).groups).toEqual([{ name: 'Food', total: 25000000 }]);
    await store().restoreExpense(binned);
    ref[2].binned = false;
    await checkEverywhere();
    expect(homeView(store().expenses).groups).toEqual([{ name: 'Food', total: 45000000 }]);
  });
});

describe('e2e expenses: month boundaries', () => {
  it('31 Dec 23:59:59.999 and 1 Jan 00:00:00.000 land in different months and years', async () => {
    await add(10000000, 'Food', new Date(2026, 11, 31, 23, 59, 59, 999));
    await add(20000000, 'Food', new Date(2027, 0, 1, 0, 0, 0, 0));
    await add(40000000, 'Rent', new Date(2027, 0, 31, 23, 59, 59, 999));
    await add(80000000, 'Rent', new Date(2027, 1, 1, 0, 0, 0, 0));
    await add(160000000, 'Bills', new Date(2025, 11, 31, 23, 59, 59, 999));
    await add(320000000, 'Bills', new Date(2026, 0, 1, 0, 0, 0, 0));
    await checkEverywhere([0, 1, 2, 12, 13]);
    const all = store().expenses;
    expect(homeView(all).monthTotal).toBe(60000000);
    expect(reportsView(all, 1).monthTotal).toBe(10000000);
    expect(reportsView(all, 12).monthTotal).toBe(320000000);
    expect(reportsView(all, 13).monthTotal).toBe(160000000);
    expect(reportsView(all, 0).lastMonthTotal).toBe(10000000);
    expect(all.map((e) => e.date).sort()).toEqual(['2025-12-31', '2026-01-01', '2026-12-31', '2027-01-01', '2027-01-31', '2027-02-01']);
  });

  it('the clock crossing midnight on 31 Dec moves the same data from "this month" to "last month"', async () => {
    setNow(new Date(2026, 11, 31, 23, 59, 59, 990));
    await add(10000000, 'Food', new Date(2026, 11, 31, 23, 59, 59, 0));
    await add(25000050, 'Rent', new Date(2026, 11, 1, 0, 0, 0, 0));
    await add(5000000, 'Food', new Date(2026, 10, 30, 23, 59, 59, 999));
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(35000050);
    expect(homeView(store().expenses).todayTotal).toBe(10000000);
    expect(reportsView(store().expenses, 0).lastMonthTotal).toBe(5000000);

    jest.setSystemTime(new Date(2027, 0, 1, 0, 0, 0, 0));
    checkViews(store().expenses, [0, 1, 2]);
    expect(homeView(store().expenses).monthTotal).toBe(0);
    expect(homeView(store().expenses).todayTotal).toBe(0);
    expect(reportsView(store().expenses, 0).lastMonthTotal).toBe(35000050);
    expect(reportsView(store().expenses, 1).monthTotal).toBe(35000050);
    expect(spendTrend(0, 35000050, 'December', 'en')).not.toBeNull();
    await add(1, 'Food', new Date(2027, 0, 1, 0, 0, 0, 0));
    await checkEverywhere();
    expect(homeView(store().expenses).monthTotal).toBe(1);
  });

  it('leap day 29 Feb stays in February; non-leap February ends on the 28th', async () => {
    setNow(new Date(2028, 2, 10, 12));
    await add(10000000, 'Food', new Date(2028, 1, 29, 23, 59, 59, 999));
    await add(20000000, 'Food', new Date(2028, 2, 1, 0, 0, 0, 0));
    await add(30000000, 'Rent', new Date(2028, 1, 1, 0, 0, 0, 0));
    await add(40000000, 'Rent', new Date(2027, 1, 28, 23, 59, 59, 999));
    await add(50000000, 'Rent', new Date(2027, 2, 1, 0, 0, 0, 0));
    await checkEverywhere([0, 1, 2, 12, 13]);
    const all = store().expenses;
    expect(reportsView(all, 1).monthTotal).toBe(40000000);
    expect(reportsView(all, 13).monthTotal).toBe(40000000);
    expect(reportsView(all, 12).monthTotal).toBe(50000000);
    expect(daysForAverage(1)).toBe(29);
    expect(daysForAverage(13)).toBe(28);
    expect(all.some((e) => e.date === '2028-02-29')).toBe(true);
  });

  it('viewing from the 31st: every earlier month offset maps to the right calendar month', async () => {
    setNow(new Date(2027, 2, 31, 12));
    const months: [number, number][] = [[2027, 2], [2027, 1], [2027, 0], [2026, 11], [2026, 10], [2026, 1]];
    for (let i = 0; i < months.length; i++) {
      await add((i + 1) * 10000000 + i, 'Food', new Date(months[i][0], months[i][1], 1, 0, 0, 0, 0));
      const lastDay = new Date(months[i][0], months[i][1] + 1, 0).getDate();
      await add((i + 1) * 1000000, 'Rent', new Date(months[i][0], months[i][1], lastDay, 23, 59, 59, 999));
    }
    await checkEverywhere([0, 1, 2, 3, 4, 13]);
    const all = store().expenses;
    [0, 1, 2, 3, 4, 13].forEach((offset, i) => {
      expect(reportsView(all, offset).monthTotal).toBe((i + 1) * 10000000 + i + (i + 1) * 1000000);
    });
  });
});

describe('e2e expenses: udhaar never leaks into expense totals', () => {
  it('giving and receiving large udhaar leaves Home, Reports and CSV unchanged', async () => {
    await add(10000000, 'Food', new Date(2027, 0, 5, 10));
    const before = homeView(store().expenses);
    const p = await createPerson('Ali');
    await createEntry(p.id, { amount: 100000000, direction: 'gave', occurredAt: new Date(2027, 0, 6) });
    await createEntry(p.id, { amount: 20000000, direction: 'received', occurredAt: new Date(2027, 0, 7) });
    await checkEverywhere();
    expect(homeView(store().expenses)).toEqual(before);
    expect(await database.get('expenses').query().fetchCount()).toBe(1);
    expect(expensesToCsv(store().expenses).split('\n')).toHaveLength(2);
  });
});

describe('e2e expenses: sorting ties', () => {
  it('equal category totals and equal amounts keep totals, shares and row counts exact', async () => {
    await add(10000000, 'Food', new Date(2027, 0, 5, 10));
    await add(10000000, 'Rent', new Date(2027, 0, 5, 10));
    await add(10000000, 'Bills', new Date(2027, 0, 5, 10));
    await checkEverywhere();
    const home = homeView(store().expenses);
    expect(home.groups.map((g) => g.total)).toEqual([10000000, 10000000, 10000000]);
    expect(home.percents).toEqual([34, 33, 33]);
    useExpensesStore.setState({ expenses: [], hydrated: false });
    await store().hydrate();
    const again = homeView(store().expenses);
    expect([...again.groups].sort((a, b) => a.name.localeCompare(b.name))).toEqual(
      [...home.groups].sort((a, b) => a.name.localeCompare(b.name)),
    );
    expect(again.percents).toEqual([34, 33, 33]);
  });

  it('rows with the same occurredAt and the same createdAt all survive hydrate with exact totals', async () => {
    const at = new Date(2027, 0, 5, 10);
    for (let i = 0; i < 20; i++) {
      const id = await store().addExpense({ note: `n${i}`, category: 'Food', amount: -(10000000 + i), occurredAt: at, source: 'manual' });
      ref.push({ id, paisas: 10000000 + i, cat: 'Food', y: 2027, m: 1, d: 5, binned: false });
    }
    await checkEverywhere();
    expect(new Set(store().expenses.map((e) => e.id)).size).toBe(20);
    const recent = homeView(store().expenses).recent;
    expect(recent).toHaveLength(4);
    expect(new Set(recent.map((e) => e.id)).size).toBe(4);
  });

  it('Home recent list orders by day then time, newest first, regardless of entry order', async () => {
    const a = await add(1, 'Food', new Date(2027, 0, 14, 9));
    const b = await add(2, 'Food', new Date(2027, 0, 15, 8));
    const c = await add(3, 'Food', new Date(2027, 0, 13, 23, 59));
    const d = await add(4, 'Food', new Date(2027, 0, 15, 11));
    const e = await add(5, 'Food', new Date(2027, 0, 14, 21));
    expect(homeView(store().expenses).recent.map((x) => x.id)).toEqual([d, b, e, a]);
    useExpensesStore.setState({ expenses: [], hydrated: false });
    await store().hydrate();
    expect(homeView(store().expenses).recent.map((x) => x.id)).toEqual([d, b, e, a]);
    expect(store().expenses.some((x) => x.id === c)).toBe(true);
  });
});

describe('e2e expenses: backup export -> import', () => {
  it('reproduces identical Home, Reports, category, percentage and CSV figures', async () => {
    const amounts = [10000000, 15000050, 20000000, 25000099, 100000000, 1, 0, 999999999999, 12345];
    const cats = ['Food', 'Rent', 'Bills', 'Transport', 'Other', 'Gym'];
    for (let i = 0; i < 60; i++) {
      const monthBack = i % 4;
      await add(amounts[i % amounts.length] + (i % 3), cats[i % cats.length], new Date(2027, 0 - monthBack, 1 + (i % 28), i % 24, i % 60, i % 60, i));
    }
    const edge = [
      new Date(2026, 11, 31, 23, 59, 59, 999),
      new Date(2027, 0, 1, 0, 0, 0, 0),
      new Date(2026, 10, 30, 23, 59, 59, 999),
      new Date(2026, 11, 1, 0, 0, 0, 0),
    ];
    for (const at of edge) await add(20000000, 'Food', at);
    for (const i of [3, 17, 40, 61]) {
      await store().moveToBin(ref[i].id);
      ref[i].binned = true;
    }
    await checkEverywhere([0, 1, 2, 3]);

    const snapshot = (all: MockExpense[]) => ({
      home: (({ groups, percents, monthTotal, todayTotal }) => ({ groups: [...groups].sort((a, b) => a.name.localeCompare(b.name)), percents: [...percents].sort(), monthTotal, todayTotal }))(homeView(all)),
      months: [0, 1, 2, 3].map((o) => {
        const r = reportsView(all, o);
        return {
          total: r.monthTotal,
          last: r.lastMonthTotal,
          groups: [...r.groups].sort((a, b) => a.name.localeCompare(b.name)),
          days: [...r.dayTotals.entries()].sort(),
          counts: [...r.counts.entries()].sort(),
        };
      }),
      csv: expensesToCsv(all).split('\n').slice(1).sort(),
      binned: all.filter((e) => e.deletedAt).map((e) => [e.amount, e.date, e.category, e.deletedAt]).sort(),
    });
    const before = snapshot(store().expenses);

    const payload = await createBackupPayload();
    const text = JSON.stringify(payload, null, 2);
    expect(isValidBackupPayload(JSON.parse(text))).toBe(true);

    await wipe();
    useExpensesStore.setState({ expenses: [], hydrated: false });
    await store().addExpense({ note: 'stale', category: 'Food', amount: -777, occurredAt: new Date(), source: 'manual' });

    mockPicked = { canceled: false, result: { text: async () => text } };
    expect(await importBackup()).toBe('restored');

    const after = snapshot(store().expenses);
    expect(after).toEqual(before);
    expect(store().expenses).toHaveLength(ref.length);
    expect(big(store().expenses.map((e) => e.amount)) + refTotal(ref)).toBe(0);

    const second = await createBackupPayload();
    const canon = (rows: RawExpenseRecord[]) => rows.map((r) => JSON.stringify(r)).sort();
    expect(canon(second.expenses)).toEqual(canon(payload.expenses));

    mockPicked = { canceled: false, result: { text: async () => JSON.stringify(second) } };
    await importBackup();
    expect(snapshot(store().expenses)).toEqual(before);
  });

  it('a canceled import changes nothing', async () => {
    await add(10000000, 'Food', new Date(2027, 0, 5, 10));
    mockPicked = { canceled: true };
    expect(await importBackup()).toBe('canceled');
    await checkEverywhere();
  });

  it('rejects a backup whose bin timestamp is zero or negative instead of silently purging the row', async () => {
    await add(10000000, 'Food', new Date(2027, 0, 5, 10));
    const good = await createBackupPayload();
    for (const deletedAt of [0, -1, -86400000]) {
      const bad = { ...good, expenses: [{ ...good.expenses[0], deletedAt }] };
      expect(isValidBackupPayload(JSON.parse(JSON.stringify(bad)))).toBe(false);
      mockPicked = { canceled: false, result: { text: async () => JSON.stringify(bad) } };
      await expect(importBackup()).rejects.toThrow();
      const badPerson = { ...good, people: [{ name: 'A', createdAt: good.createdAt, deletedAt, entries: [] }] };
      expect(isValidBackupPayload(JSON.parse(JSON.stringify(badPerson)))).toBe(false);
    }
    await checkEverywhere();
    expect(isValidBackupPayload({ ...good, expenses: [{ ...good.expenses[0], deletedAt: 1 }] })).toBe(true);
    expect(isValidBackupPayload({ ...good, expenses: [{ ...good.expenses[0], deletedAt: null }] })).toBe(true);
  });
});

describe('e2e expenses: overlapping store actions', () => {
  it('a hydrate or bin purge overlapping with saves never drops a saved row from the totals', async () => {
    for (let i = 0; i < 40; i++) {
      const input = (n: number) => ({ note: 'r', category: 'Food', amount: -(10000000 + n), occurredAt: new Date(2027, 0, 5, 10), source: 'manual' as const });
      const push = (id: string, n: number) => ref.push({ id, paisas: 10000000 + n, cat: 'Food', y: 2027, m: 1, d: 5, binned: false });
      tick();
      if (i % 4 === 0) {
        const [, id] = await Promise.all([store().hydrate(), store().addExpense(input(i))]);
        push(id, i);
      } else if (i % 4 === 1) {
        const [id] = await Promise.all([store().addExpense(input(i)), store().hydrate()]);
        push(id, i);
      } else if (i % 4 === 2) {
        const [, id, id2] = await Promise.all([store().purgeExpiredBinItems(), store().addExpense(input(i)), store().addExpense(input(i + 1000))]);
        push(id, i);
        push(id2, i + 1000);
      } else {
        const victim = ref.find((r) => !r.binned)!;
        const [id] = await Promise.all([store().addExpense(input(i)), store().moveToBin(victim.id), store().hydrate()]);
        push(id, i);
        victim.binned = true;
      }
      checkViews(store().expenses, [0]);
    }
    await checkEverywhere();
  });
});

describe('e2e expenses: CSV export', () => {
  it('every exported amount equals the stored integer, digit for digit', async () => {
    const cases: [number, string][] = [
      [10000000, '-100000.00'],
      [15000050, '-150000.50'],
      [20000000, '-200000.00'],
      [20000001, '-200000.01'],
      [100000000, '-1000000.00'],
      [999999999999, '-9999999999.99'],
      [1, '-0.01'],
      [10, '-0.10'],
      [99, '-0.99'],
      [100, '-1.00'],
      [0, '0.00'],
    ];
    for (let i = 0; i < cases.length; i++) await add(cases[i][0], 'Food', new Date(2027, 0, 1 + i, 10), `row${i}`);
    await checkEverywhere();
    const rows = expensesToCsv(store().expenses).split('\n').slice(1).map((l) => l.split(','));
    for (let i = 0; i < cases.length; i++) {
      const row = rows.find((r) => r[2] === `row${i}`)!;
      expect(row[4]).toBe(cases[i][1]);
      expect(row[0]).toBe(`2027-01-${pad(1 + i)}`);
    }
  });
});

describe('e2e expenses: 1500 rows', () => {
  it('stays exact and responsive', async () => {
    let seed = 20270115;
    const rnd = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return seed % n;
    };
    const cats = ['Food', 'Rent', 'Bills', 'Transport', 'Other', 'Gym', 'Travel', 'Health'];
    const raws: RawExpenseRecord[] = [];
    const bulk: Ref[] = [];
    for (let i = 0; i < 1200; i++) {
      const paisas = i % 50 === 0 ? 100000000 + rnd(100) : i % 7 === 0 ? 10000000 + rnd(10000000) : 1 + rnd(500000);
      const at = new Date(2027, 0 - rnd(5), 1 + rnd(28), rnd(24), rnd(60), rnd(60), rnd(1000));
      const binned = i % 97 === 0;
      const cat = cats[rnd(cats.length)];
      raws.push({
        amount: -paisas,
        category: cat,
        note: `bulk ${i}`,
        occurredAt: at.toISOString(),
        source: i % 2 ? 'manual' : 'ocr',
        createdAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
        deletedAt: binned ? Date.now() - DAY : undefined,
      });
      bulk.push({ id: '', paisas, cat, y: at.getFullYear(), m: at.getMonth() + 1, d: at.getDate(), binned });
    }
    const t0 = performance.now();
    await replaceAllExpenses(raws);
    await store().hydrate();
    const hydrateMs = performance.now() - t0;
    const byNote = new Map(store().expenses.map((e) => [e.note, e.id]));
    bulk.forEach((r, i) => (r.id = byNote.get(`bulk ${i}`)!));
    ref = bulk;
    for (let i = 0; i < 300; i++) {
      await add(1 + rnd(30000000), cats[rnd(cats.length)], new Date(2027, 0 - rnd(3), 1 + rnd(28), rnd(24), rnd(60)));
    }
    expect(store().expenses).toHaveLength(1500);

    const t1 = performance.now();
    for (let i = 0; i < 20; i++) {
      homeView(store().expenses);
      reportsView(store().expenses, i % 5);
    }
    const aggMs = (performance.now() - t1) / 20;
    const t2 = performance.now();
    expensesToCsv(store().expenses);
    const csvMs = performance.now() - t2;

    await checkEverywhere([0, 1, 2, 3, 4]);

    const payload = await createBackupPayload();
    mockPicked = { canceled: false, result: { text: async () => JSON.stringify(payload) } };
    const t3 = performance.now();
    await importBackup();
    const importMs = performance.now() - t3;
    expect(store().expenses).toHaveLength(1500);
    expect(big(store().expenses.filter((e) => !e.deletedAt).map((e) => e.amount))).toBe(-refTotal(refLive()));
    for (const o of [0, 1, 2, 3, 4]) expect(reportsView(store().expenses, o).monthTotal).toBe(refTotal(refMonth(o)));

    expect(hydrateMs).toBeLessThan(8000);
    expect(aggMs).toBeLessThan(250);
    expect(csvMs).toBeLessThan(500);
    expect(importMs).toBeLessThan(15000);
    expect(await fetchAllExpenses()).toHaveLength(1500);
  }, 120000);
});
