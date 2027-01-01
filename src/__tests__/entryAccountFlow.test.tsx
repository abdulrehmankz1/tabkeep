import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

let mockParams: Record<string, string> = {};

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
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: jest.fn(),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));

import AddTransaction from '../../app/add-transaction';
import { database } from '../db/index';
import { createAccount, ensureDefaultAccount } from '../db/repositories/accounts';
import { createPerson } from '../db/repositories/people';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';
import { balanceByAccount } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { usePeopleStore } from '../store/usePeopleStore';

const mounted: ReactTestRenderer[] = [];
let personId = '';
let bankId = '';

async function press(r: ReactTestRenderer, match: string | RegExp) {
  const node = r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (typeof match === 'string'
        ? n.props.testID === match
        : match.test(String(n.props.accessibilityLabel))),
  )[0];
  if (!node) throw new Error(`No pressable for ${match}`);
  await act(async () => {
    await node.props.onPress();
  });
}

async function submit(params: Record<string, string>, accountOption?: string) {
  mockParams = { personId, ...params };
  let r!: ReactTestRenderer;
  act(() => {
    r = create(createElement(AddTransaction));
  });
  mounted.push(r);
  if (accountOption) {
    await press(r, 'entry-account-chip');
    await press(r, accountOption);
  }
  await press(r, /^Save/);
}

const entries = () => usePeopleStore.getState().people[0].entries;
const balances = () => [balanceByAccount(PRIMARY_ACCOUNT_ID), balanceByAccount(bankId)];

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
  await ensureDefaultAccount(1);
  bankId = (await createAccount({ name: 'Bank', kind: 'bank', openingBalance: 0 })).id;
  personId = (await createPerson('Areesh')).id;
  await useAccountsStore.getState().reload();
  await usePeopleStore.getState().reload();
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
});

describe('an entry moves money in the chosen account', () => {
  it('lowers the account when giving and raises it when receiving', async () => {
    await submit({ direction: 'gave', amount: '50000' });
    expect(balances()).toEqual([-50_000, 0]);
    await submit({ direction: 'received', amount: '50000' }, `account-option-${bankId}`);
    expect(balances()).toEqual([-50_000, 50_000]);
    expect(entries()).toHaveLength(2);
  });

  it('follows edits to another account, no account and back', async () => {
    await submit({ direction: 'gave', amount: '50000' });
    const entryId = entries()[0].id;
    await submit({ entryId }, `account-option-${bankId}`);
    expect(balances()).toEqual([0, -50_000]);
    await submit({ entryId }, 'account-option-none');
    expect(balances()).toEqual([0, 0]);
    await submit({ entryId }, `account-option-${PRIMARY_ACCOUNT_ID}`);
    expect(balances()).toEqual([-50_000, 0]);
    expect(entries()).toHaveLength(1);
  });

  it('moves no money without an account, even after an untouched edit', async () => {
    await submit({ direction: 'gave', amount: '50000' }, 'account-option-none');
    await submit({ entryId: entries()[0].id });
    expect(balances()).toEqual([0, 0]);
  });

  it('comes back with the same account after delete and undo', async () => {
    await submit({ direction: 'gave', amount: '50000' }, `account-option-${bankId}`);
    const [entry] = entries();
    await act(() => usePeopleStore.getState().deleteEntry(personId, entry.id));
    expect(balances()).toEqual([0, 0]);
    await act(() => usePeopleStore.getState().restoreEntry(personId, entry));
    expect(balances()).toEqual([0, -50_000]);
  });
});
