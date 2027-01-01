import { database } from '../db/index';
import { incomingEntryId } from '../db/repositories/people';
import { PRIMARY_ACCOUNT_ID as CASH } from '../lib/accountMeta';
import { createBackupPayload, importBackup } from '../lib/backup';
import { movementFromTransfer } from '../lib/entryMovement';
import { personPayerRef } from '../lib/expensePayer';
import { __setSyncClientForTests, startSync, stopSync, syncNow } from '../lib/sync/syncEngine';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';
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
jest.mock('../lib/supabase', () => ({ isLocalAuth: false, supabase: {}, auth: {} }));
jest.mock('../lib/sync/connectivity', () => ({ isOnline: async () => true }));
let mockPicked = '';
jest.mock('expo-file-system', () => ({
  File: class {
    static async pickFileAsync(): Promise<unknown> {
      return { canceled: false, result: { text: async () => mockPicked } };
    }
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));

jest.setTimeout(60000);

type Direction = 'gave' | 'received';
type Entry = { id: string; person: string; amount: number; direction: Direction; account?: string };
type Expense = { person: string; amount: number; binned: boolean };
type Movement = { account: string; signed: number };
type Ledger = {
  people: Record<string, { binned: boolean }>;
  entries: Record<string, Entry>;
  expenses: Record<string, Expense>;
  orphans: Record<string, Movement>;
};

const REQUESTS = ['11111111-2222-4333-8444-555555555555', '66666666-2222-4333-8444-555555555555'];
const RPCS = ['pull_changes', 'pull_finance_changes', 'push_changes', 'push_finance_changes'];
const WHEN = new Date(2026, 5, 1, 9);
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const people = () => usePeopleStore.getState();
const expenses = () => useExpensesStore.getState();
const accounts = () => useAccountsStore.getState();
const personNamed = (name: string) => people().people.find((p) => p.name === name)!;
const signed = (e: { amount: number; direction: Direction }) =>
  e.direction === 'gave' ? -e.amount : e.amount;

function sequence(seed: number) {
  let state = seed * 7919 + 13;
  return (limit: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * limit);
  };
}

async function reload() {
  await Promise.all([people().hydrate(), expenses().hydrate(), hydrateFinance()]);
}

function expectedFigures({ people: persons, entries, expenses: paid, orphans }: Ledger, bank: string) {
  const movements = [
    ...Object.values(orphans),
    ...Object.values(entries).flatMap((e) =>
      e.account ? [{ account: e.account, signed: signed(e) }] : [],
    ),
  ];
  const total = (account: string) =>
    movements.filter((m) => m.account === account).reduce((sum, m) => sum + m.signed, 0);
  const plain = Object.values(entries).map((e) =>
    [e.person, e.id, e.direction, e.amount, e.account ?? 'none'].join(' '),
  );
  const owed = Object.entries(paid)
    .filter(([, e]) => !e.binned && persons[e.person])
    .map(([note, e]) => [e.person, note, 'received', e.amount, 'none'].join(' '));
  return {
    entries: [...plain, ...owed].sort(),
    binned: Object.keys(persons).filter((name) => persons[name].binned).sort(),
    movements: movements.length,
    cash: total(CASH),
    bank: total(bank),
  };
}

function shownFigures(bank: string) {
  const accountByEntry = new Map(
    accounts().transfers.map((t) => [t.id, movementFromTransfer(t)?.accountId]),
  );
  const noteByExpense = new Map(expenses().expenses.map((e) => [e.id, e.note]));
  return {
    entries: people()
      .people.flatMap((p) =>
        p.entries.map((e) =>
          [
            p.name,
            noteByExpense.get(e.id) ?? e.id,
            e.direction,
            e.amount,
            accountByEntry.get(e.id) ?? 'none',
          ].join(' '),
        ),
      )
      .sort(),
    binned: people().people.filter((p) => p.deletedAt).map((p) => p.name).sort(),
    movements: accounts().transfers.length,
    cash: balanceByAccount(CASH),
    bank: balanceByAccount(bank),
  };
}

async function createUser(next: (limit: number) => number) {
  const bank = await accounts().addAccount({ name: 'Bank', kind: 'bank', balanceStartAt: 1 });
  await accounts().updateAccount(CASH, { balanceStartAt: 1 });
  let ledger: Ledger = { people: {}, entries: {}, expenses: {}, orphans: {} };
  let saved: { file: string; ledger: Ledger } | undefined;
  let undo: { entry: Entry; personId: string; shown: any } | undefined;
  let counter = 0;

  const pick = <T>(list: readonly T[]): T | undefined => list[next(list.length)];
  const livePerson = () =>
    pick(Object.keys(ledger.people).filter((name) => !ledger.people[name].binned));
  const liveEntry = () =>
    pick(Object.values(ledger.entries).filter((e) => !ledger.people[e.person].binned));
  const anAccount = () => pick([CASH, bank, undefined]);
  const aDirection = (): Direction => (next(2) ? 'gave' : 'received');
  const anAmount = () => (1 + next(900)) * 100;

  const actions = {
    async addPerson() {
      const name = `Person ${++counter}`;
      await people().addPerson(name);
      ledger.people[name] = { binned: false };
    },
    async addEntry() {
      const person = livePerson();
      if (!person) return;
      const input = { amount: anAmount(), direction: aDirection(), account: anAccount() };
      const before = new Set(personNamed(person).entries.map((e) => e.id));
      await people().addEntry(personNamed(person).id, {
        amount: input.amount,
        direction: input.direction,
        occurredAt: WHEN,
        accountId: input.account,
      });
      const { id } = personNamed(person).entries.find((e) => !before.has(e.id))!;
      ledger.entries[id] = { id, person, ...input };
    },
    async editEntry() {
      const entry = liveEntry();
      if (!entry) return;
      const patch = { amount: anAmount(), direction: aDirection() };
      const choice = next(2) ? undefined : (anAccount() ?? null);
      await people().updateEntry(personNamed(entry.person).id, entry.id, {
        ...patch,
        occurredAt: WHEN.getTime(),
        accountId: choice,
      });
      Object.assign(entry, patch);
      if (choice !== undefined) entry.account = choice ?? undefined;
    },
    async deleteEntry() {
      const entry = liveEntry();
      if (!entry) return;
      const person = personNamed(entry.person);
      const shown = person.entries.find((e) => e.id === entry.id)!;
      await people().deleteEntry(person.id, entry.id);
      delete ledger.entries[entry.id];
      undo = { entry: { ...entry }, personId: person.id, shown };
    },
    async undoDelete() {
      if (!undo) return;
      const { entry, personId, shown } = undo;
      undo = undefined;
      await people().restoreEntry(personId, shown);
      const person = ledger.people[entry.person];
      if (person && !person.binned) ledger.entries[entry.id] ??= entry;
    },
    async acceptRequest() {
      const person = livePerson();
      const request = pick(REQUESTS)!;
      if (!person) return;
      const id = incomingEntryId(request);
      const figures = { amount: anAmount(), direction: aDirection() };
      await people().acceptIncomingEntry(personNamed(person).id, request, {
        ...figures,
        occurredAt: WHEN.getTime(),
      });
      if (ledger.entries[id]) return;
      ledger.entries[id] = { id, person, ...figures, account: ledger.orphans[id]?.account };
      delete ledger.orphans[id];
      if (undo?.entry.id === id) undo = undefined;
    },
    async addPaidExpense() {
      const person = livePerson();
      if (!person) return;
      const note = `Expense ${++counter}`;
      const amount = anAmount();
      const id = await expenses().addExpense({
        amount: -amount,
        category: 'Food',
        note,
        occurredAt: WHEN,
        source: 'manual',
      });
      await accounts().setExpenseAccount(id, personPayerRef(personNamed(person).id));
      await people().reload();
      ledger.expenses[note] = { person, amount, binned: false };
    },
    async toggleExpense() {
      const note = pick(Object.keys(ledger.expenses));
      if (!note) return;
      const { id } = expenses().expenses.find((e) => e.note === note)!;
      const expense = ledger.expenses[note];
      await (expense.binned ? expenses().restoreExpense(id) : expenses().moveToBin(id));
      expense.binned = !expense.binned;
    },
    async togglePerson() {
      const name = pick(Object.keys(ledger.people));
      if (!name) return;
      const { binned } = ledger.people[name];
      const { id } = personNamed(name);
      await (binned ? people().restorePerson(id) : people().moveToBin(id));
      ledger.people[name].binned = !binned;
    },
    async deletePerson() {
      const name = pick(Object.keys(ledger.people));
      if (!name || next(2)) return;
      await people().permanentlyDelete(personNamed(name).id);
      delete ledger.people[name];
      for (const entry of Object.values(ledger.entries).filter((e) => e.person === name)) {
        if (entry.account)
          ledger.orphans[entry.id] = { account: entry.account, signed: signed(entry) };
        delete ledger.entries[entry.id];
      }
    },
    async backUp() {
      saved = { file: JSON.stringify(await createBackupPayload()), ledger: copy(ledger) };
    },
    async restore() {
      if (!saved) return;
      mockPicked = saved.file;
      await importBackup();
      ledger = copy(saved.ledger);
      undo = undefined;
    },
  };

  const names = Object.keys(actions) as (keyof typeof actions)[];
  const common: (keyof typeof actions)[] = ['addEntry', 'editEntry', 'deleteEntry', 'undoDelete', 'acceptRequest'];
  return {
    bank,
    start: async () => {
      for (const name of ['addPerson', 'addPerson', 'addEntry', 'addPaidExpense', 'acceptRequest'] as const)
        await actions[name]();
    },
    act: async () => {
      const name = pick(next(2) ? common : names)!;
      await actions[name]();
      return name;
    },
    expected: () => expectedFigures(ledger, bank),
  };
}

let server: FakeServer;

const goOffline = () =>
  __setSyncClientForTests({
    rpc: async () => {
      throw new Error('Network request failed');
    },
  } as any);

beforeEach(async () => {
  stopSync();
  await database.write(() => database.unsafeResetDatabase());
  await reload();
  goOffline();
  startSync();
  await syncNow();
});
afterEach(() => {
  jest.restoreAllMocks();
  stopSync();
  __setSyncClientForTests(null);
});

async function syncWith(
  log: string[],
  next: (limit: number) => number,
  act: () => Promise<string>,
) {
  const moment = RPCS[next(RPCS.length)];
  const before = next(2) === 0;
  const lost = next(5) === 0;
  const acts = next(3);
  let used = false;
  __setSyncClientForTests({
    rpc: async (name: string, args: any) => {
      const chosen = name === moment && !used;
      if (chosen) used = true;
      const during = async () => {
        for (let i = 0; chosen && i < acts; i++) log.push(`  ${moment}: ${await act()}`);
      };
      if (before) await during();
      const result = await server.rpc(name, copy(args));
      if (!before) await during();
      if (chosen && lost) throw new Error('Network request failed');
      return result;
    },
  } as any);
  log.push(`sync ${moment} before=${before} lost=${lost}`);
  await syncNow();
  goOffline();
}

describe.each([0, 5000])('every ledger feature together, cursor overlap %i', (overlap) => {
  it.each([1, 2, 3, 4, 5, 6])(
    'shows exactly what the user did, on this phone and a new one, sequence %i',
    async (seed) => {
      const next = sequence(seed);
      const log: string[] = [];
      server = new FakeServer(overlap);
      const user = await createUser(next);
      await user.start();
      const check = async () => {
        await reload();
        expect({ log, ...shownFigures(user.bank) }).toEqual({ log, ...user.expected() });
      };
      for (let step = 0; step < 30; step++) {
        if (next(3) === 0) await syncWith(log, next, user.act);
        else log.push(await user.act());
        await check();
      }
      __setSyncClientForTests(server as any);
      for (let i = 0; i < 3; i++) await syncNow();
      await check();

      stopSync();
      await database.write(() => database.unsafeResetDatabase());
      startSync();
      for (let i = 0; i < 2; i++) await syncNow();
      log.push('new phone');
      await check();
    },
  );
});
