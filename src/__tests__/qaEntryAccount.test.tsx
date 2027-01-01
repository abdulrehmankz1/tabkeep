import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement } from 'react';
import { Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

let mockParams: Record<string, string> = {};
const mockSafePush = jest.fn();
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
  safePush: (href: string) => mockSafePush(href),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success' }),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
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

import AccountDetail from '../../app/account/[id]';
import AddTransaction from '../../app/add-transaction';
import PersonDetail from '../../app/person/[id]';
import { database } from '../db/index';
import { t } from '../i18n';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { createBackupPayload, importBackup } from '../lib/backup';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import { movementFromTransfer } from '../lib/entryMovement';
import { personPayerRef } from '../lib/expensePayer';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount, netWorth, totalAvailable } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const CASH = PRIMARY_ACCOUNT_ID;
const DAY = 86_400_000;
const mounted: ReactTestRenderer[] = [];
let areesh = '';
let bank = '';

const people = () => usePeopleStore.getState();
const accounts = () => useAccountsStore.getState();
const person = (id = areesh) => people().people.find((p) => p.id === id);
const entries = (id = areesh) => person(id)?.entries ?? [];
const owed = (id = areesh) =>
  entries(id).reduce((n, e) => n + (e.direction === 'gave' ? e.amount : -e.amount), 0);
const balances = () => [balanceByAccount(CASH), balanceByAccount(bank)];
const accountOf = (entryId: string) => {
  const row = accounts().transfers.find((x) => x.id === entryId);
  return row && movementFromTransfer(row)?.accountId;
};
const cashName = () => accounts().accounts.find((a) => a.id === CASH)!.name;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

function open(screen: () => React.ReactNode, params: Record<string, string>) {
  mockParams = params;
  let r!: ReactTestRenderer;
  act(() => {
    r = create(createElement(screen));
  });
  mounted.push(r);
  return r;
}

function openRoute(route: string) {
  const [path, query] = route.split('?');
  expect(path).toBe('/add-transaction');
  return open(AddTransaction, Object.fromEntries(new URLSearchParams(query)));
}

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const labelled = (label: string) => (n: ReactTestInstance) =>
  String(n.props.accessibilityLabel).startsWith(label);
const withId = (id: string) => (n: ReactTestInstance) => n.props.testID === id;

async function press(r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!node) throw new Error('No matching pressable');
  await act(async () => {
    await node.props.onPress();
  });
}
const pick = async (r: ReactTestRenderer, accountId: string) => {
  await press(r, withId('entry-account-chip'));
  await press(r, withId(`account-option-${accountId}`));
};
const save = async (r: ReactTestRenderer) => {
  await press(r, labelled('Save'));
  await settle();
};

async function record(
  amount: number,
  direction: 'gave' | 'received',
  accountId?: string | null,
  occurredAt = new Date(Date.now() - DAY),
  personId = areesh,
) {
  const before = new Set(entries(personId).map((e) => e.id));
  await act(() =>
    people().addEntry(personId, { amount, direction, note: 'loan', occurredAt, accountId }),
  );
  return entries(personId).find((e) => !before.has(e.id))!;
}

function change(entryId: string, patch: object) {
  const { amount, direction, note, occurredAt } = entries().find((e) => e.id === entryId)!;
  return act(() =>
    people().updateEntry(areesh, entryId, {
      amount,
      direction,
      note,
      occurredAt: occurredAt!,
      ...patch,
    }),
  );
}

async function spend(amount: number, payerRef: string) {
  let id = '';
  await act(async () => {
    id = await useExpensesStore.getState().addExpense({
      note: 'Food',
      category: 'Food',
      amount: -amount,
      occurredAt: new Date(),
      source: 'manual',
    });
    await accounts().setExpenseAccount(id, payerRef);
    await people().reload();
  });
  return id;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  usePeopleStore.setState({ people: [], hydrated: true });
  useExpensesStore.setState({ expenses: [], hydrated: true });
  await hydrateFinance();
  await accounts().updateAccount(CASH, { openingBalance: 100_000, balanceStartAt: 1 });
  bank = await accounts().addAccount({ name: 'Bank', kind: 'bank', openingBalance: 200_000 });
  areesh = await people().addPerson('Areesh');
});

afterEach(async () => {
  jest.restoreAllMocks();
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
    useSettingsStore.setState({ language: 'en' });
    useSnackbarStore.getState().hide();
  });
});

describe('money given and received', () => {
  it('moves exactly the entered amount and is never income or an expense', async () => {
    await record(50_000, 'gave', CASH);
    expect(balances()).toEqual([50_000, 200_000]);
    await record(50_000, 'received', bank);
    expect(balances()).toEqual([50_000, 250_000]);
    expect(totalAvailable()).toBe(300_000);
    expect(useExpensesStore.getState().expenses).toEqual([]);
    expect(useIncomeStore.getState().incomes).toEqual([]);
  });

  it('follows a date edit into and out of the future', async () => {
    const { id } = await record(30_000, 'gave', CASH);
    await change(id, { occurredAt: Date.now() + 5 * DAY });
    expect(balances()[0]).toBe(100_000);
    await change(id, { occurredAt: Date.now() - 2 * DAY });
    expect(balances()[0]).toBe(70_000);
  });

  it('switches account and direction in one save', async () => {
    const { id } = await record(30_000, 'gave', CASH);
    const r = open(AddTransaction, { personId: areesh, entryId: id });
    await press(r, (n) => /switch direction/.test(String(n.props.accessibilityLabel)));
    await pick(r, bank);
    await save(r);
    expect(balances()).toEqual([100_000, 230_000]);
    expect(owed()).toBe(-30_000);
    expect(accounts().transfers).toHaveLength(1);
  });

  it.each([
    ['gave', 260_000],
    ['received', 140_000],
  ] as const)('settles up into the chosen account when the user %s first', async (first, bankAfter) => {
    await record(60_000, first, null);
    const screen = open(PersonDetail, { id: areesh });
    await press(screen, labelled('Settle up'));
    const composer = openRoute(mockSafePush.mock.calls[0][0]);
    await pick(composer, bank);
    await save(composer);
    expect(owed()).toBe(0);
    expect(balances()).toEqual([100_000, bankAfter]);
  });

  it('leaves entries made before this feature alone through reloads and edits', async () => {
    const { id } = await record(40_000, 'gave');
    const r = open(AddTransaction, { personId: areesh, entryId: id });
    await save(r);
    await change(id, { amount: 10_000, direction: 'received' });
    await act(() => hydrateFinance());
    expect(balances()).toEqual([100_000, 200_000]);
    expect(accounts().transfers).toEqual([]);
  });
});

describe('deleting from the person screen', () => {
  it('returns the money and takes it again on undo', async () => {
    const { id } = await record(50_000, 'gave', bank);
    const r = open(PersonDetail, { id: areesh });
    expect(texts(r)).toContain('from Bank');
    await press(r, (n) => n.props.accessibilityHint === t('people.entry.openA11y'));
    await press(r, labelled(t('people.entry.delete')));
    act(() => useDialogStore.getState().confirm());
    await settle();
    expect(balances()).toEqual([100_000, 200_000]);
    expect(entries()).toEqual([]);
    act(() => useSnackbarStore.getState().action());
    await settle();
    expect(balances()).toEqual([100_000, 150_000]);
    expect(accountOf(id)).toBe(bank);
    expect(texts(r)).toContain('from Bank');
  });

  it('undoes into an account archived in the meantime', async () => {
    const entry = await record(50_000, 'gave', bank);
    await act(() => people().deleteEntry(areesh, entry.id));
    await act(() => accounts().archiveAccount(bank));
    await act(() => people().restoreEntry(areesh, entry));
    expect(balances()).toEqual([100_000, 150_000]);
  });
});

describe('an expense paid by a person', () => {
  it('never moves an account however it is changed', async () => {
    const id = await spend(9_000, personPayerRef(areesh));
    const unmoved = async () => {
      expect(balances()).toEqual([100_000, 200_000]);
      expect(await database.get('transfers').query().fetchCount()).toBe(0);
    };
    expect(owed()).toBe(-9_000);
    await unmoved();
    const r = open(AddTransaction, { personId: areesh, entryId: id });
    expect(r.root.findAll(withId('entry-account-chip'))).toHaveLength(0);
    await act(() => accounts().setExpenseAccount(id, bank));
    expect(balances()).toEqual([100_000, 191_000]);
    await act(() => accounts().setExpenseAccount(id, personPayerRef(areesh)));
    await unmoved();
    await act(() => useExpensesStore.getState().moveToBin(id));
    await unmoved();
    await act(() => useExpensesStore.getState().restoreExpense(id));
    await unmoved();
  });

  it('does not decide the suggested account', async () => {
    await record(100, 'gave', bank, undefined);
    await spend(9_000, personPayerRef(areesh));
    const r = open(AddTransaction, { personId: areesh, direction: 'gave' });
    expect(texts(r)).toContain('From Bank');
  });
});

describe('a person in the bin or deleted', () => {
  it('leaves every balance alone and names the movement properly', async () => {
    await record(50_000, 'gave', CASH);
    await record(20_000, 'received', bank);
    const totals = () => [...balances(), totalAvailable(), netWorth()];
    const before = totals();
    const title = () => texts(open(AccountDetail, { id: CASH })).find((x) => /^To /.test(x));
    expect(title()).toBe('To Areesh');
    await act(() => people().moveToBin(areesh));
    await act(() => hydrateFinance());
    expect(totals()).toEqual(before);
    await act(() => people().restorePerson(areesh));
    expect(totals()).toEqual(before);
    await act(() => people().moveToBin(areesh));
    await act(() => people().permanentlyDelete(areesh));
    await act(() => hydrateFinance());
    expect(totals()).toEqual(before);
    expect(title()).toBe('To Deleted person');
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + (BIN_RETENTION_DAYS + 5) * DAY);
    await act(() => hydrateFinance());
    expect(totals()).toEqual(before);
  });
});

describe('account screen', () => {
  it('shows the entry and opens it for editing', async () => {
    await record(50_000, 'gave', CASH);
    const r = open(AccountDetail, { id: CASH });
    expect(texts(r)).toContain('To Areesh');
    await press(r, labelled('To Areesh'));
    expect(mockSafePush).toHaveBeenCalledTimes(1);
    const composer = openRoute(mockSafePush.mock.calls[0][0]);
    await pick(composer, bank);
    await save(composer);
    expect(texts(r)).not.toContain('To Areesh');
    expect(texts(open(AccountDetail, { id: bank }))).toContain('To Areesh');
    expect(balances()).toEqual([100_000, 150_000]);
  });

  it('keeps an archived account on its entry while other fields change', async () => {
    const { id } = await record(50_000, 'received', bank);
    await act(() => accounts().archiveAccount(bank));
    const r = open(AddTransaction, { personId: areesh, entryId: id });
    await press(r, (n) => /switch direction/.test(String(n.props.accessibilityLabel)));
    await save(r);
    expect(accountOf(id)).toBe(bank);
    expect(balances()).toEqual([100_000, 150_000]);
  });

  it('keeps the other account right when one is deleted for good', async () => {
    const { id } = await record(50_000, 'gave', bank);
    await act(() => accounts().moveToBin(bank));
    await act(() => accounts().permanentlyDelete(bank));
    await change(id, { amount: 10_000 });
    expect(balanceByAccount(CASH)).toBe(100_000);
    expect(texts(open(PersonDetail, { id: areesh }))).toContain('from deleted account');
    await change(id, { accountId: CASH });
    expect(balanceByAccount(CASH)).toBe(90_000);
  });
});

describe('ordinary transfers next to entries', () => {
  it('can still be added, edited, binned, restored and deleted', async () => {
    const entry = await record(10_000, 'gave', CASH);
    const input = { fromAccountId: CASH, toAccountId: bank, occurredAt: new Date() };
    const store = accounts();
    const id = await store.addTransfer({ ...input, amount: 5_000 });
    expect(balances()).toEqual([85_000, 205_000]);
    await store.updateTransfer(id, { ...input, amount: 7_000 });
    expect(balances()).toEqual([83_000, 207_000]);
    await store.moveTransferToBin(id);
    expect(balances()).toEqual([90_000, 200_000]);
    await store.restoreTransfer(id);
    expect(balances()).toEqual([83_000, 207_000]);
    await store.moveTransferToBin(id);
    await store.permanentlyDeleteTransfer(id);
    expect(accounts().transfers.map((x) => x.id)).toEqual([entry.id]);
    expect(balances()).toEqual([90_000, 200_000]);
  });
});

describe('Roman Urdu', () => {
  it('names the account and the person naturally', async () => {
    await record(50_000, 'gave', CASH);
    await record(20_000, 'received', bank);
    await act(async () => void useSettingsStore.setState({ language: 'ur' }));
    expect(texts(open(PersonDetail, { id: areesh }))).toEqual(
      expect.arrayContaining([`${cashName()} se`, 'Bank mein']),
    );
    expect(texts(open(AccountDetail, { id: CASH }))).toContain('Areesh ko');
    expect(texts(open(AccountDetail, { id: bank }))).toContain('Areesh se');
    const r = open(AddTransaction, { personId: areesh, direction: 'gave' });
    await press(r, withId('entry-account-chip'));
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Paise kis account se gaye?', 'Account record na karein']),
    );
    await act(() => people().permanentlyDelete(areesh));
    expect(texts(open(AccountDetail, { id: CASH }))).toContain('Delete kiya gaya person ko');
  });
});

describe('backup', () => {
  async function backup(edit: (payload: any) => void = () => {}) {
    const payload = JSON.parse(JSON.stringify(await createBackupPayload()));
    edit(payload);
    mockText = JSON.stringify(payload);
    return payload;
  }
  async function restore() {
    await act(async () => void (await importBackup()));
    areesh = people().people.find((p) => p.name === 'Areesh')?.id ?? '';
  }

  it('replaces later changes and leaves restored entries editable', async () => {
    await record(50_000, 'gave', CASH);
    await spend(3_000, personPayerRef(areesh));
    await backup();
    const [old] = entries().filter((e) => e.direction === 'gave');
    await change(old.id, { accountId: bank, amount: 1 });
    await record(7_777, 'received', bank);
    await restore();
    expect(balances()).toEqual([50_000, 200_000]);
    expect(entries()).toHaveLength(2);
    const entry = entries().find((e) => e.direction === 'gave')!;
    expect(accountOf(entry.id)).toBe(CASH);
    await change(entry.id, { accountId: bank });
    expect(balances()).toEqual([100_000, 150_000]);
    await act(() => people().deleteEntry(areesh, entry.id));
    await act(() => people().restoreEntry(areesh, { ...entry }));
    expect(balances()).toEqual([100_000, 150_000]);
  });

  it.each([1, 2])('restores a version %i file without accounts and counts once', async (version) => {
    await record(50_000, 'gave', CASH);
    await backup((payload) => {
      payload.version = version;
      for (const key of ['accounts', 'transfers', 'incomes', 'goals', 'goalEntries'])
        delete payload[key];
      for (const p of payload.people) for (const e of p.entries) delete e.accountId;
    });
    await restore();
    await restore();
    expect(entries()).toHaveLength(1);
    expect(owed()).toBe(50_000);
    expect(balances()).toEqual([50_000, 200_000]);
  });

  it('ignores an account written on the entry of an expense', async () => {
    await spend(3_000, personPayerRef(areesh));
    await backup((payload) => (payload.people[0].entries[0].accountId = CASH));
    await restore();
    expect(owed()).toBe(-3_000);
    expect(balances()).toEqual([100_000, 200_000]);
    expect(accounts().transfers).toEqual([]);
  });

  it('counts a repeated movement of a deleted person once', async () => {
    await record(50_000, 'gave', CASH);
    await act(() => people().permanentlyDelete(areesh));
    await backup((payload) => payload.transfers.push({ ...payload.transfers[0] }));
    await restore();
    expect(balances()).toEqual([50_000, 200_000]);
    expect(accounts().transfers).toHaveLength(1);
  });
});
