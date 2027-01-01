import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
let mockParams: Record<string, string> = {};
let mockText = '';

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
  return {
    database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }),
    getDatabaseSetupError: () => null,
  };
});
jest.mock('expo-file-system', () => ({
  File: class {
    static async pickFileAsync(): Promise<unknown> {
      return { canceled: false, result: { text: async () => mockText } };
    }
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: unknown) => mockSafePush(href),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));

import { EntryComposer } from '../../app/add-expense';
import { PersonTimeline } from '../components/people/PersonTimeline';
import { groupEntriesByMonth } from '../components/people/personStats';
import { database } from '../db/index';
import Person from '../db/models/Person';
import Transaction from '../db/models/Transaction';
import { t } from '../i18n';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { createBackupPayload, importBackup } from '../lib/backup';
import { isValidBackupPayload } from '../lib/backupPayload';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { personPayerRef } from '../lib/expensePayer';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

jest.setTimeout(30000);

const WHEN = new Date(2026, 5, 1, 9);
const OPENING = 1_000_000;
const expenses = () => useExpensesStore.getState();
const accounts = () => useAccountsStore.getState();
const people = () => usePeopleStore.getState();
const personNamed = (name: string) => people().people.find((p) => p.name === name)!;
const cash = () => balanceByAccount(PRIMARY_ACCOUNT_ID);

async function ledger() {
  const [rows, persons] = await Promise.all([
    database.get<Transaction>('transactions').query().fetch(),
    database.get<Person>('people').query().fetch(),
  ]);
  const names = new Map(persons.map((p) => [p.id, p.name]));
  return rows.map((r) => ({
    id: r.id,
    person: names.get(r.personId),
    amount: r.amount,
    direction: r.direction,
    note: r.note,
    at: +r.occurredAt,
  }));
}

async function expectLedger(expected: Awaited<ReturnType<typeof ledger>>) {
  expect(await ledger()).toEqual(expected);
  const shown = people().people.flatMap((p) =>
    p.entries.map((e) => ({
      id: e.id,
      person: p.name,
      amount: e.amount,
      direction: e.direction,
      note: e.note,
      at: e.occurredAt,
    })),
  );
  expect(shown).toEqual(expected);
}

const owed = (id: string, person: string, over: object = {}) => ({
  id,
  person,
  amount: 50_000,
  direction: 'received' as const,
  note: 'Lunch',
  at: +WHEN,
  ...over,
});

async function spend(payerRef?: string, note = 'Lunch') {
  const id = await expenses().addExpense({
    note,
    category: 'Food',
    amount: -50_000,
    occurredAt: WHEN,
    source: 'manual',
  });
  if (payerRef) await accounts().setExpenseAccount(id, payerRef);
  return id;
}

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

function composer(params: Record<string, string>) {
  mockParams = params;
  return render(createElement(EntryComposer));
}

const byTestId = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');

function press(r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!node) throw new Error('No matching pressable');
  return act(async () => {
    await node.props.onPress();
  });
}
const pressId = (r: ReactTestRenderer, id: string) => press(r, (n) => n.props.testID === id);
const pressLabel = (r: ReactTestRenderer, label: string) =>
  press(r, (n) => String(n.props.accessibilityLabel).startsWith(label));

async function pick(r: ReactTestRenderer, option: string) {
  await pressId(r, 'account-picker-chip');
  await pressId(r, option);
}

async function timelineAction(entryId: string, name: string, action: string) {
  const who = personNamed(name);
  const r = render(
    createElement(PersonTimeline, {
      groups: groupEntriesByMonth(
        who.entries.filter((e) => e.id === entryId),
        'en',
      ),
      personId: who.id,
      todayKey: '2026-06-02',
    }),
  );
  await press(r, (n) => n.props.accessibilityHint === t('people.entry.openA11y'));
  await pressLabel(r, action);
}

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  mockSafePush.mockClear();
  mockParams = {};
  usePeopleStore.setState({ people: [], hydrated: false });
  useExpensesStore.setState({ expenses: [], hydrated: false });
  await hydrateFinance();
  await accounts().updateAccount(PRIMARY_ACCOUNT_ID, {
    openingBalance: OPENING,
    balanceStartAt: 0,
  });
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
    useSnackbarStore.getState().hide();
  });
});

describe('Add expense saved to the database', () => {
  it('one save records the expense and one debt, and Cash does not move', async () => {
    const areesh = await people().addPerson('Areesh');
    expect(cash()).toBe(OPENING);
    const r = composer({ amount: '500' });
    await pick(r, `payer-person-${areesh}`);
    await pressLabel(r, 'Save');
    expect(expenses().expenses).toHaveLength(1);
    const [saved] = expenses().expenses;
    expect(saved).toMatchObject({ amount: -50_000, category: saved.note });
    await expectLedger([owed(saved.id, 'Areesh', { note: saved.note, at: saved.occurredAt })]);
    expect(cash()).toBe(OPENING);
  });

  it('a normal save still debits Cash and touches nobody', async () => {
    await people().addPerson('Areesh');
    const r = composer({ amount: '500' });
    await pressLabel(r, 'Save');
    expect(expenses().expenses).toHaveLength(1);
    await expectLedger([]);
    expect(cash()).toBe(OPENING - 50_000);
  });

  it('income saved after picking a person credits Cash and creates no debt', async () => {
    const areesh = await people().addPerson('Areesh');
    const r = composer({ amount: '500' });
    await pick(r, `payer-person-${areesh}`);
    await pressLabel(r, t('income.mode.income'));
    await pressId(r, 'account-picker-chip');
    expect(byTestId(r, `account-option-${PRIMARY_ACCOUNT_ID}`).length).toBe(1);
    expect(byTestId(r, 'payer-people').length).toBe(0);
    expect(byTestId(r, `payer-person-${areesh}`).length).toBe(0);
    await pressId(r, `account-option-${PRIMARY_ACCOUNT_ID}`);
    await pressLabel(r, 'Save');
    expect(useIncomeStore.getState().incomes).toEqual([
      expect.objectContaining({ accountId: PRIMARY_ACCOUNT_ID, amount: 50_000 }),
    ]);
    expect(expenses().expenses).toEqual([]);
    await expectLedger([]);
    expect(cash()).toBe(OPENING + 50_000);
  });

  it('the payer of the last expense is not preselected for the next one', async () => {
    const areesh = await people().addPerson('Areesh');
    await spend(personPayerRef(areesh));
    const r = composer({ amount: '500' });
    expect(byTestId(r, 'payer-debt-note').length).toBe(0);
    await pressLabel(r, 'Save');
    expect(await ledger()).toHaveLength(1);
    expect(cash()).toBe(OPENING - 50_000);
  });
});

describe('editing the payer in the form', () => {
  it('moves person A to B, then to an account, then back to a person', async () => {
    const a = await people().addPerson('A');
    const b = await people().addPerson('B');
    const id = await spend(personPayerRef(a));

    const toB = composer({ id });
    await pick(toB, `payer-person-${b}`);
    await pressLabel(toB, t('expenses.saveChanges'));
    await expectLedger([owed(id, 'B')]);
    expect(cash()).toBe(OPENING);

    const toCash = composer({ id });
    await pick(toCash, `account-option-${PRIMARY_ACCOUNT_ID}`);
    await pressLabel(toCash, t('expenses.saveChanges'));
    await expectLedger([]);
    expect(cash()).toBe(OPENING - 50_000);

    const toA = composer({ id });
    await pick(toA, `payer-person-${a}`);
    await pressLabel(toA, t('expenses.saveChanges'));
    await expectLedger([owed(id, 'A')]);
    expect(cash()).toBe(OPENING);
    expect(expenses().expenses).toHaveLength(1);
  });

  it('saving unchanged keeps a binned payer and the debt', async () => {
    const a = await people().addPerson('A');
    const id = await spend(personPayerRef(a));
    await people().moveToBin(a);
    const r = composer({ id });
    await pressLabel(r, t('expenses.saveChanges'));
    await people().restorePerson(a);
    await expectLedger([owed(id, 'A')]);
    expect(cash()).toBe(OPENING);
  });

  it('a permanently deleted payer can be replaced by an account', async () => {
    const a = await people().addPerson('A');
    const id = await spend(personPayerRef(a));
    await people().permanentlyDelete(a);
    await expectLedger([]);
    expect(cash()).toBe(OPENING);
    const r = composer({ id });
    await pick(r, `account-option-${PRIMARY_ACCOUNT_ID}`);
    await pressLabel(r, t('expenses.saveChanges'));
    await expectLedger([]);
    expect(cash()).toBe(OPENING - 50_000);
  });
});

describe('expense changes keep the ledger and Cash right', () => {
  it('amount, note and date edits update the same entry beside ordinary ones', async () => {
    const a = await people().addPerson('A');
    await people().addEntry(a, { amount: 900, direction: 'gave', note: 'own', occurredAt: WHEN });
    const [own] = await ledger();
    const id = await spend(personPayerRef(a));
    const later = new Date(2026, 5, 4, 18);
    await expenses().updateExpense(id, {
      note: 'Dinner',
      category: 'Food',
      amount: -72_500,
      occurredAt: later,
    });
    const rows = await ledger();
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(
      expect.arrayContaining([own, owed(id, 'A', { amount: 72_500, note: 'Dinner', at: +later })]),
    );
    expect(cash()).toBe(OPENING);
  });

  it('bin removes the debt, an edited payer survives restore, permanent delete ends it', async () => {
    const a = await people().addPerson('A');
    const b = await people().addPerson('B');
    const id = await spend(personPayerRef(a));
    await expenses().moveToBin(id);
    await expectLedger([]);
    await accounts().setExpenseAccount(id, personPayerRef(b));
    await expectLedger([]);
    await expenses().restoreExpense(id);
    await expectLedger([owed(id, 'B')]);
    await expenses().moveToBin(id);
    await expenses().permanentlyDelete(id);
    await expectLedger([]);
    expect(people().people.map((p) => p.name).sort()).toEqual(['A', 'B']);
    expect(cash()).toBe(OPENING);
  });

  it('a payer purged from the bin takes the debt along and it never returns', async () => {
    const a = await people().addPerson('A');
    const id = await spend(personPayerRef(a));
    await people().moveToBin(a);
    await database.write(async () => {
      const record = await database.get<Person>('people').find(a);
      await record.update((p) => {
        p.deletedAt = Date.now() - (BIN_RETENTION_DAYS + 1) * 86400000;
      });
    });
    await people().hydrate();
    await expenses().updateExpense(id, {
      note: 'x',
      category: 'Food',
      amount: -1,
      occurredAt: WHEN,
    });
    await expectLedger([]);
    expect(expenses().expenses).toHaveLength(1);
    expect(cash()).toBe(OPENING);
  });

  it('account-paid expenses keep following their account', async () => {
    const bank = await accounts().addAccount({
      name: 'Bank',
      kind: 'bank',
      openingBalance: 200_000,
      balanceStartAt: 0,
    });
    await people().addPerson('A');
    const id = await spend(bank);
    expect([cash(), balanceByAccount(bank)]).toEqual([OPENING, 150_000]);
    await expenses().moveToBin(id);
    expect(balanceByAccount(bank)).toBe(200_000);
    await expenses().restoreExpense(id);
    await accounts().setExpenseAccount(id, PRIMARY_ACCOUNT_ID);
    expect([cash(), balanceByAccount(bank)]).toEqual([OPENING - 50_000, 200_000]);
    await expectLedger([]);
  });
});

describe('linked entry on the person timeline', () => {
  it('delete bins the expense with the debt, and undo brings both back', async () => {
    const a = await people().addPerson('A');
    const id = await spend(personPayerRef(a));
    await timelineAction(id, 'A', t('people.entry.deleteExpense'));
    await expectLedger([owed(id, 'A')]);
    await act(async () => {
      await useDialogStore.getState().onConfirm();
    });
    await expectLedger([]);
    expect(expenses().expenses[0].deletedAt).toEqual(expect.any(Number));
    await act(async () => {
      await useSnackbarStore.getState().current?.onAction?.();
    });
    await expectLedger([owed(id, 'A')]);
    expect(expenses().expenses[0].deletedAt).toBeUndefined();
  });

  it('edit opens the expense', async () => {
    const a = await people().addPerson('A');
    const id = await spend(personPayerRef(a));
    await timelineAction(id, 'A', t('people.entry.editExpense'));
    expect(mockSafePush).toHaveBeenCalledWith(`/add-expense?id=${id}`);
  });
});

describe('backup of person-paid expenses', () => {
  it('restores live and binned expenses, a binned payer and same-named people', async () => {
    const first = await people().addPerson('Twin', '111');
    const second = await people().addPerson('Twin', '222');
    const gone = await people().addPerson('Binned');
    await people().addEntry(second, { amount: 5, direction: 'gave', note: 'own', occurredAt: WHEN });
    await spend(personPayerRef(second), 'live');
    const binned = await spend(personPayerRef(first), 'binned');
    await expenses().moveToBin(binned);
    await spend(personPayerRef(gone), 'by binned person');
    await people().moveToBin(gone);
    await spend(undefined, 'cash');
    expect(cash()).toBe(OPENING - 50_000);

    mockText = JSON.stringify(await createBackupPayload());
    expect(JSON.parse(mockText).version).toBe(3);
    expect(isValidBackupPayload(JSON.parse(mockText))).toBe(true);
    await database.write(() => database.unsafeResetDatabase());
    for (let round = 0; round < 2; round++) {
      expect(await importBackup()).toBe('restored');
      const idOf = (note: string) => expenses().expenses.find((e) => e.note === note)!.id;
      const byPhone = (phone: string) => people().people.find((p) => p.phone === phone)!;
      expect(byPhone('111').entries).toEqual([]);
      expect(byPhone('222').entries.map((e) => e.note).sort()).toEqual(['live', 'own']);
      expect(personNamed('Binned').deletedAt).toEqual(expect.any(Number));
      const rows = await ledger();
      expect(rows).toHaveLength(3);
      expect(rows.find((e) => e.note === 'live')!.id).toBe(idOf('live'));
      expect(rows.find((e) => e.note === 'by binned person')!.id).toBe(idOf('by binned person'));
      expect(cash()).toBe(OPENING - 50_000);
      mockText = JSON.stringify(await createBackupPayload());
    }
    const restored = expenses().expenses.find((e) => e.note === 'binned')!;
    await expenses().restoreExpense(restored.id);
    expect(people().people.find((p) => p.phone === '111')!.entries).toEqual([
      expect.objectContaining({ id: restored.id, amount: 50_000, direction: 'received' }),
    ]);
    expect(cash()).toBe(OPENING - 50_000);
  });

  it('an old backup without payer fields replaces person-paid data cleanly', async () => {
    const a = await people().addPerson('A');
    await spend(personPayerRef(a));
    const iso = WHEN.toISOString();
    mockText = JSON.stringify({
      version: 2,
      createdAt: iso,
      expenses: [
        { amount: -700, category: 'Food', note: 'old', occurredAt: iso, source: 'manual', createdAt: iso },
      ],
      people: [
        {
          name: 'Old friend',
          createdAt: iso,
          entries: [
            { amount: 300, direction: 'received', note: 'loan', occurredAt: iso, createdAt: iso },
          ],
        },
      ],
      settings: { currencyCode: 'PKR', themePreference: 'dark' },
    });
    expect(await importBackup()).toBe('restored');
    await expectLedger([
      { id: expect.any(String), person: 'Old friend', amount: 300, direction: 'received', note: 'loan', at: +WHEN },
    ]);
    const [only] = expenses().expenses;
    expect(only.note).toBe('old');
    expect((await ledger())[0].id).not.toBe(only.id);
    expect(accounts().links.size).toBe(0);
    expect(cash()).toBe(OPENING - 700);
  });
});
