import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

const mockRouterPush = jest.fn();
let mockParams: Record<string, string> = {};
let mockRequests: Record<string, unknown>[] = [];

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
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    push: (href: unknown) => mockRouterPush(href),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/ui/BottomSheet', () => {
  const { createElement: h } = require('react');
  const { View } = require('react-native');
  return {
    BottomSheet: ({ visible, children }: { visible: boolean; children: unknown }) =>
      visible ? h(View, { testID: 'sheet' }, children) : null,
  };
});
jest.mock('../components/people/ViewingBadge', () => ({
  ViewingBadge: () => null,
  badgeKind: () => 'none',
}));

jest.mock('../lib/entryRequest', () => ({
  ...jest.requireActual('../lib/entryRequest'),
  listEntryRequests: async () => ({ ok: true, data: mockRequests }),
}));
jest.mock('../store/useAppFlowStore', () => ({
  useAppFlowStore: jest.requireActual('zustand').create(() => ({ isSignedIn: true, user: null })),
}));
jest.mock('../lib/supabase', () => ({ isLocalAuth: false, supabase: {}, auth: {} }));

import PeopleMonthScreen from '../../app/people-month';
import { database } from '../db/index';
import { t } from '../i18n';
import { PRIMARY_ACCOUNT_ID as CASH, PRIMARY_ACCOUNT_NAME } from '../lib/accountMeta';
import { hydrateFinance } from '../store/financeHydration';
import { balanceByAccount } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useEntryRequestsStore } from '../store/useEntryRequestsStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const store = () => usePeopleStore.getState();
const entry = () => store().people[0].entries[0];
let tree: ReactTestRenderer;
let person = '';

const pressable = (match: (props: Record<string, any>) => boolean) =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && match(n.props))[0];
const row = () => pressable((p) => p.accessibilityHint === t('people.entry.openA11y'));
const shown = () => JSON.stringify(tree.toJSON());
const run = (task: () => unknown) => act(async () => void (await task()));

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await Promise.all([store().hydrate(), hydrateFinance()]);
  await useAccountsStore.getState().updateAccount(CASH, { balanceStartAt: 1 });
  person = await store().addPerson('Areesh');
  const occurredAt = new Date();
  await store().addEntry(person, {
    amount: 50_000,
    direction: 'gave',
    note: 'Food',
    occurredAt,
    accountId: CASH,
  });
  mockRequests = [
    {
      entryId: entry().id,
      token: 'a'.repeat(48),
      status: 'pending',
      snapshot: {
        amount: 50_000,
        direction: 'gave',
        note: 'Food',
        occurredAt: occurredAt.getTime(),
      },
      createdAt: 1,
      respondedAt: null,
    },
  ];
  mockParams = { personId: person };
  await run(() => {
    tree = create(createElement(PeopleMonthScreen));
  });
  await run(() => useEntryRequestsStore.getState().refresh());
});

afterEach(() => {
  act(() => tree.unmount());
  useEntryRequestsStore.getState().clear();
});

describe('an entry with an account and a sent request in the month of a person', () => {
  it('shows both on the row and to screen readers', () => {
    const account = t('people.timeline.account.gave', { name: PRIMARY_ACCOUNT_NAME });
    expect(shown()).toContain(account);
    expect(shown()).toContain(t('requests.badge.pending', { name: 'Areesh' }));
    expect(row().props.accessibilityLabel).toContain(account);
    expect(row().props.accessibilityLabel).toContain(
      t('requests.state.pending', { name: 'Areesh' }),
    );
  });

  it('keeps the request current when only the account changes', async () => {
    await run(() =>
      store().updateEntry(person, entry().id, {
        amount: 50_000,
        direction: 'gave',
        note: 'Food',
        occurredAt: entry().occurredAt,
        accountId: null,
      }),
    );
    expect(shown()).not.toContain(t('people.timeline.account.gave', { name: PRIMARY_ACCOUNT_NAME }));
    expect(shown()).toContain(t('requests.badge.pending', { name: 'Areesh' }));
    expect(balanceByAccount(CASH)).toBe(0);
  });

  it('returns the money on delete and brings back all three on undo', async () => {
    expect(balanceByAccount(CASH)).toBe(-50_000);
    await run(() => row().props.onPress());
    for (const id of ['option-request', 'option-requestCancel', 'option-edit'])
      expect(pressable((p) => p.testID === id)).toBeDefined();
    await run(() => pressable((p) => p.testID === 'option-delete').props.onPress());
    await run(() => useDialogStore.getState().onConfirm?.());
    expect(store().people[0].entries).toEqual([]);
    expect(balanceByAccount(CASH)).toBe(0);
    await run(() => useSnackbarStore.getState().current?.onAction?.());
    expect(balanceByAccount(CASH)).toBe(-50_000);
    expect(shown()).toContain(t('people.timeline.account.gave', { name: PRIMARY_ACCOUNT_NAME }));
    expect(shown()).toContain(t('requests.badge.pending', { name: 'Areesh' }));
  });
});
