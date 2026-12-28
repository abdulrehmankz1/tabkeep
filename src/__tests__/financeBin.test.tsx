import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement } from 'react';
import { Text } from 'react-native';
import { act, create, ReactTestInstance } from 'react-test-renderer';

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), success: jest.fn(), warning: jest.fn(), error: jest.fn(), selection: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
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

import { FinanceBinSections, useFinanceBin } from '../components/bin/FinanceBin';
import { database } from '../db/index';
import { createAccount, createTransfer, ensureDefaultAccount } from '../db/repositories/accounts';
import { addGoalEntry, createGoal } from '../db/repositories/goals';
import { createIncome } from '../db/repositories/incomes';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { hydrateFinance } from '../store/financeHydration';
import {
  deleteAccountWithUndo,
  deleteTransferWithUndo,
  useAccountsStore,
} from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { deleteGoalEntryWithUndo, deleteGoalWithUndo, useGoalsStore } from '../store/useGoalsStore';
import { deleteIncomeWithUndo, useIncomeStore } from '../store/useIncomeStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

function Harness() {
  const bin = useFinanceBin();
  return createElement(
    Text,
    { testID: 'count' },
    String(bin.count),
    createElement(FinanceBinSections, { bin, startIndex: 0 }),
  );
}

const T0 = new Date(2026, 5, 1, 9);
let renderer: ReturnType<typeof create>;

function all(node: ReactTestInstance, pred: (n: ReactTestInstance) => boolean) {
  return node.findAll(pred);
}
function label(text: string) {
  return all(
    renderer.root,
    (n) => n.props.accessibilityLabel === text && typeof n.props.onPress === 'function',
  );
}
function texts() {
  return all(renderer.root, (n) => (n.type as unknown) === Text).map((n) =>
    [n.props.children].flat(Infinity).join(''),
  );
}

async function mountBin() {
  await act(async () => {
    await hydrateFinance();
  });
  await act(async () => {
    renderer = create(createElement(Harness));
  });
}

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  useAccountsStore.setState({ accounts: [], transfers: [], links: new Map(), hydrated: false });
  useIncomeStore.setState({ incomes: [], hydrated: false });
  useGoalsStore.setState({ goals: [], entries: [], hydrated: false });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  useSnackbarStore.getState().hide();
  jest.restoreAllMocks();
});

async function seed() {
  await ensureDefaultAccount(T0.getTime());
  const bank = await createAccount({ name: 'HBL', kind: 'bank', openingBalance: 100000 });
  const income = await createIncome({
    accountId: PRIMARY_ACCOUNT_ID,
    amount: 250000,
    category: 'Salary',
    occurredAt: T0,
  });
  const transfer = await createTransfer({
    fromAccountId: PRIMARY_ACCOUNT_ID,
    toAccountId: bank.id,
    amount: 5000,
    occurredAt: T0,
  });
  const goal = await createGoal({
    name: 'Bike',
    icon: 'bag',
    color: '#E3B35E',
    targetAmount: 900000,
  });
  const goal2 = await createGoal({
    name: 'Phone',
    icon: 'bag',
    color: '#E3B35E',
    targetAmount: 500000,
  });
  const entry = await addGoalEntry(goal2.id, {
    accountId: PRIMARY_ACCOUNT_ID,
    kind: 'deposit',
    amount: 70000,
    occurredAt: T0,
  });
  await hydrateFinance();
  return { bank, income, transfer, goal, goal2, entry };
}

describe('Bin shows finance items', () => {
  it('lists a deleted account, income, goal and goal deposit, and restores each', async () => {
    const s = await seed();
    await deleteAccountWithUndo(s.bank.id);
    await deleteIncomeWithUndo(s.income.id);
    await deleteGoalWithUndo(s.goal.id);
    await deleteGoalEntryWithUndo(s.entry.id);
    await mountBin();

    expect(renderer.root.findByProps({ testID: 'count' }).props.children[0]).toBe('4');
    const shown = texts().join('|');
    expect(shown).toContain('HBL');
    expect(shown).toContain('Salary');
    expect(shown).toContain('Bike');
    expect(shown).toContain('Deposit · Phone');

    await act(async () => {
      label('Restore, HBL')[0].props.onPress();
    });
    await act(async () => {
      label('Restore, Salary')[0].props.onPress();
    });
    await act(async () => {
      label('Restore, Bike')[0].props.onPress();
    });
    await act(async () => {
      label('Restore, Deposit · Phone')[0].props.onPress();
    });

    expect(
      useAccountsStore.getState().accounts.find((a) => a.id === s.bank.id)?.deletedAt,
    ).toBeUndefined();
    expect(
      useIncomeStore.getState().incomes.find((i) => i.id === s.income.id)?.deletedAt,
    ).toBeUndefined();
    expect(
      useGoalsStore.getState().goals.find((g) => g.id === s.goal.id)?.deletedAt,
    ).toBeUndefined();
    expect(
      useGoalsStore.getState().entries.find((e) => e.id === s.entry.id)?.deletedAt,
    ).toBeUndefined();
    expect(renderer.root.findByProps({ testID: 'count' }).props.children[0]).toBe('0');
  });

  it('lists a deleted transfer with both account names and restores it', async () => {
    const s = await seed();
    await deleteTransferWithUndo(s.transfer.id);
    await mountBin();
    expect(texts().join('|')).toContain('Primary → HBL');
    await act(async () => {
      label('Restore, Primary → HBL')[0].props.onPress();
    });
    expect(
      useAccountsStore.getState().transfers.find((x) => x.id === s.transfer.id)?.deletedAt,
    ).toBeUndefined();
  });

  it('deletes forever only after the confirm dialog, then drops the item', async () => {
    const s = await seed();
    await deleteIncomeWithUndo(s.income.id);
    await mountBin();
    await act(async () => {
      label('Delete, Salary')[0].props.onPress();
    });
    expect(useIncomeStore.getState().incomes.some((i) => i.id === s.income.id)).toBe(true);
    expect(useDialogStore.getState().visible).toBe(true);
    await act(async () => {
      await (useDialogStore.getState().onConfirm as () => Promise<void>)();
    });
    expect(useIncomeStore.getState().incomes.some((i) => i.id === s.income.id)).toBe(false);
  });

  it('shows nothing for live items and never lists goal deposits of a deleted goal twice', async () => {
    const s = await seed();
    await deleteGoalEntryWithUndo(s.entry.id);
    await deleteGoalWithUndo(s.goal2.id);
    await mountBin();
    expect(renderer.root.findByProps({ testID: 'count' }).props.children[0]).toBe('1');
    expect(texts().join('|')).toContain('Phone');
    expect(texts().join('|')).not.toContain('Deposit · Phone');
  });
});
