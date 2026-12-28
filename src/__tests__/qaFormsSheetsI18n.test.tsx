import { createElement, ReactElement } from 'react';
import { Keyboard, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: jest.fn() },
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: jest.fn(),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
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
jest.mock('react-native-calendars', () => ({
  Calendar: () => null,
  LocaleConfig: { locales: {} },
}));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));

import AccountDetail from '../../app/account/[id]';
import Accounts from '../../app/accounts';
import AddAccount from '../../app/add-account';
import { EntryComposer } from '../../app/add-expense';
import AddGoal from '../../app/add-goal';
import AddIncome from '../../app/add-income';
import GoalDetail from '../../app/goal/[id]';
import Goals from '../../app/goals';
import IncomeList from '../../app/income-list';
import IncomeDetail from '../../app/income/[id]';
import TransferScreen from '../../app/transfer';
import { AccountPickerSheet } from '../components/accounts/AccountPickerSheet';
import { AmountKeypadSheet } from '../components/accounts/AmountKeypadSheet';
import { CategoryFilterDropdown } from '../components/CategoryFilterDropdown';
import { DatePickerSheet } from '../components/DatePickerSheet';
import { GoalEntrySheet } from '../components/goals/GoalEntrySheet';
import { MarkBoughtSheet } from '../components/goals/MarkBoughtSheet';
import { IncomeCategorySheet } from '../components/income/IncomeCategoryTiles';
import { OptionSheet } from '../components/OptionSheet';
import { TimePickerSheet } from '../components/TimePickerSheet';
import { IconButton } from '../components/ui/IconButton';
import { dictionaries, type Language } from '../i18n';
import type { AccountItem, TransferItem } from '../lib/accountBalance';
import type { GoalEntryItem, GoalItem } from '../lib/goalProgress';
import type { IncomeItem } from '../lib/incomeTotals';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeCategoriesStore } from '../store/useIncomeCategoriesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSettingsStore } from '../store/useSettingsStore';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

function account(over: Partial<AccountItem> = {}): AccountItem {
  return {
    id: 'primary',
    name: 'Primary',
    kind: 'cash',
    icon: 'wallet',
    color: '#A9B0A8',
    openingBalance: 1_000,
    balanceStartAt: NOW - 30 * DAY,
    isDefault: true,
    archived: false,
    sortOrder: 0,
    createdAt: NOW - 30 * DAY,
    ...over,
  };
}

const accounts = [
  account(),
  account({ id: 'savings', name: 'Savings', kind: 'savings', isDefault: false, sortOrder: 1 }),
  account({ id: 'old', name: 'Old', archived: true, isDefault: false, sortOrder: 2 }),
];

const transfer: TransferItem = {
  id: 't1',
  fromAccountId: 'primary',
  toAccountId: 'savings',
  amount: 900_000,
  note: 'move',
  date: '2026-06-14',
  time: '10:00 AM',
  occurredAt: NOW - DAY,
  createdAt: NOW - DAY,
};

const incomeItem = {
  id: 'i1',
  accountId: 'primary',
  amount: 20_000,
  category: 'Salary',
  note: 'pay',
  date: '2026-06-14',
  time: '9:00 AM',
  occurredAt: NOW - DAY,
  source: 'manual',
  createdAt: NOW - DAY,
} as IncomeItem;

function goal(over: Partial<GoalItem> = {}): GoalItem {
  return {
    id: 'g1',
    name: 'Bike',
    icon: 'car',
    color: '#8FB3E0',
    targetAmount: 100_000,
    targetDate: NOW + 60 * DAY,
    status: 'active',
    createdAt: NOW - 10 * DAY,
    ...over,
  };
}

const entries: GoalEntryItem[] = [
  {
    id: 'e1',
    goalId: 'g1',
    accountId: 'primary',
    kind: 'deposit',
    amount: 5_000,
    date: '2026-06-14',
    time: '11:00 AM',
    occurredAt: NOW - DAY,
    createdAt: NOW - DAY,
  },
  {
    id: 'e2',
    goalId: 'g2',
    accountId: 'primary',
    kind: 'purchase',
    amount: 5_000,
    date: '2026-06-13',
    time: '11:00 AM',
    occurredAt: NOW - 2 * DAY,
    createdAt: NOW - 2 * DAY,
  },
];

function seed() {
  useAccountsStore.setState({ accounts, transfers: [transfer], links: new Map(), hydrated: true });
  useIncomeStore.setState({ incomes: [incomeItem], hydrated: true });
  useGoalsStore.setState({
    goals: [
      goal(),
      goal({ id: 'g2', name: 'Phone', status: 'completed', completedAt: NOW - DAY }),
      goal({ id: 'g3', name: 'Trip', status: 'archived' }),
      goal({ id: 'g4', name: 'Late', targetDate: NOW - 5 * DAY }),
    ],
    entries,
    hydrated: true,
  });
  useExpensesStore.setState({
    expenses: [
      {
        id: 'x1',
        note: 'Lunch',
        time: '1:00 PM',
        dateGroup: '',
        date: '2026-06-14',
        occurredAt: NOW - DAY + 1000,
        amount: -3_000,
        color: '#fff',
        icon: 'utensils',
        category: 'Food',
      },
    ],
  } as never);
  useIncomeCategoriesStore.setState({ customs: [] });
}

const mounted: ReactTestRenderer[] = [];

function render(el: ReactElement): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  return r;
}

function press(r: ReactTestRenderer, label: string) {
  const node = r.root.findAll(
    (n: ReactTestInstance) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  )[0];
  act(() => {
    node.props.onPress();
  });
}

const KEY_LIKE = /^[a-z][A-Za-z]*(\.[A-Za-z0-9_]+)+$/;
const PLACEHOLDER = /\{[a-zA-Z]+\}/;

function visibleStrings(r: ReactTestRenderer): string[] {
  const out: string[] = [];
  for (const n of r.root.findAllByType(Text)) {
    const s = [n.props.children].flat().filter((c) => typeof c === 'string' || typeof c === 'number').join('');
    if (s) out.push(s);
  }
  for (const n of r.root.findAll((x) => typeof x.type === 'string')) {
    for (const p of ['accessibilityLabel', 'accessibilityHint', 'placeholder']) {
      if (typeof n.props[p] === 'string' && n.props[p]) out.push(n.props[p]);
    }
  }
  return out;
}

function leaks(r: ReactTestRenderer): string[] {
  return visibleStrings(r).filter(
    (s) => KEY_LIKE.test(s) || PLACEHOLDER.test(s) || s.includes('undefined') || s.includes('NaN'),
  );
}

function unlabelledIconButtons(r: ReactTestRenderer): number {
  return r.root
    .findAllByType(IconButton)
    .filter((n) => typeof n.props.accessibilityLabel !== 'string' || !n.props.accessibilityLabel.trim())
    .length;
}

beforeEach(() => {
  mockParams = {};
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  seed();
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
  useSettingsStore.setState({ language: 'en' });
});

describe('locale key parity for the new features', () => {
  it.each(['accounts.', 'goals.', 'income.'])('%s keys exist in both languages', (prefix) => {
    const keys = (lang: Language) =>
      Object.keys(dictionaries[lang])
        .filter((k) => k.startsWith(prefix))
        .sort();
    expect(keys('ur')).toEqual(keys('en'));
  });

  it('every placeholder used in English exists in Urdu for the same key', () => {
    const mismatched: string[] = [];
    for (const key of Object.keys(dictionaries.en)) {
      if (!/^(accounts|goals|income)\./.test(key)) continue;
      const en = (dictionaries.en[key].match(/\{\w+\}/g) ?? []).sort().join();
      const ur = ((dictionaries.ur[key] ?? '').match(/\{\w+\}/g) ?? []).sort().join();
      if (en !== ur) mismatched.push(key);
    }
    expect(mismatched).toEqual([]);
  });
});

describe('leak detector', () => {
  it('catches a raw key, a left-over placeholder and an unlabelled icon button', () => {
    const r = render(
      createElement(
        Text,
        null,
        createElement(Text, null, 'accounts.form.nope'),
        createElement(Text, null, 'Saved {amount}'),
      ),
    );
    expect(leaks(r)).toEqual(['accounts.form.nope', 'Saved {amount}']);
    const b = render(createElement(IconButton, { icon: 'x', accessibilityLabel: ' ', onPress: () => undefined }));
    expect(unlabelledIconButtons(b)).toBe(1);
  });
});

type Case = [string, () => ReactElement, Record<string, string>, ((r: ReactTestRenderer) => void)?];

const t = (key: string) => dictionaries[useSettingsStore.getState().language][key] ?? key;

const screens: Case[] = [
  ['accounts list', () => createElement(Accounts), {}, (r) => press(r, t('accounts.list.showArchived'))],
  ['account detail', () => createElement(AccountDetail), { id: 'primary' }, (r) => press(r, t('accounts.detail.more'))],
  ['archived account detail', () => createElement(AccountDetail), { id: 'old' }],
  ['missing account', () => createElement(AccountDetail), { id: 'nope' }],
  ['add account', () => createElement(AddAccount), {}],
  ['edit account', () => createElement(AddAccount), { id: 'savings' }],
  ['new transfer', () => createElement(TransferScreen), {}],
  ['edit transfer (over balance)', () => createElement(TransferScreen), { id: 't1' }],
  ['same-account transfer', () => createElement(TransferScreen), { from: 'primary', to: 'primary' }],
  ['missing transfer', () => createElement(TransferScreen), { id: 'gone' }],
  ['add expense', () => createElement(EntryComposer), {}],
  ['add income', () => createElement(AddIncome), {}],
  ['edit income', () => createElement(AddIncome), { id: 'i1' }],
  ['income list', () => createElement(IncomeList), {}],
  ['income detail', () => createElement(IncomeDetail), { id: 'i1' }],
  ['missing income', () => createElement(IncomeDetail), { id: 'nope' }],
  ['goals list', () => createElement(Goals), {}, (r) => press(r, t('goals.completedShow'))],
  ['goal detail', () => createElement(GoalDetail), { id: 'g1' }, (r) => press(r, t('goals.detail.more'))],
  ['completed goal', () => createElement(GoalDetail), { id: 'g2' }],
  ['archived goal', () => createElement(GoalDetail), { id: 'g3' }],
  ['overdue goal', () => createElement(GoalDetail), { id: 'g4' }],
  ['missing goal', () => createElement(GoalDetail), { id: 'nope' }],
  ['add goal', () => createElement(AddGoal), {}],
  ['edit goal', () => createElement(AddGoal), { id: 'g1' }],
  [
    'withdraw sheet (too much)',
    () => createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'withdraw', onClose: () => undefined }),
    {},
    (r) => {
      press(r, '9');
      press(r, '9');
      press(r, '9');
    },
  ],
  [
    'deposit sheet (over balance)',
    () => createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose: () => undefined }),
    {},
    (r) => {
      press(r, '9');
      press(r, '9');
      press(r, '9');
    },
  ],
  ['mark bought sheet', () => createElement(MarkBoughtSheet, { visible: true, goalId: 'g1', onClose: () => undefined }), {}],
  ['account picker', () => createElement(AccountPickerSheet, { visible: true, onClose: () => undefined, onSelect: () => undefined, onAddAccount: () => undefined }), {}],
  ['amount keypad sheet', () => createElement(AmountKeypadSheet, { visible: true, title: 'x', expression: '', onDone: () => undefined, onClose: () => undefined }), {}],
  ['income category sheet', () => createElement(IncomeCategorySheet, { visible: true, onClose: () => undefined, onAdded: () => undefined }), {}],
];

describe.each(['en', 'ur'] as Language[])('%s rendering', (language) => {
  it.each(screens.map((c) => [c[0], c] as const))('%s shows no raw keys, placeholders or unlabelled icon buttons', (_name, [, make, params, interact]) => {
    useSettingsStore.setState({ language });
    mockParams = params;
    const r = render(make());
    if (interact) interact(r);
    expect(leaks(r)).toEqual([]);
    expect(unlabelledIconButtons(r)).toBe(0);
  });
});

describe('dismissKeyboard on picker sheets', () => {
  let dismiss: jest.SpyInstance;
  beforeEach(() => {
    dismiss = jest.spyOn(Keyboard, 'dismiss');
  });
  afterEach(() => dismiss.mockRestore());

  function opens(make: (visible: boolean) => ReactElement) {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(make(false));
    });
    mounted.push(r);
    const before = dismiss.mock.calls.length;
    act(() => {
      r.update(make(true));
    });
    return { before, after: dismiss.mock.calls.length };
  }

  it.each<[string, (v: boolean) => ReactElement]>([
    ['AccountPickerSheet', (v) => createElement(AccountPickerSheet, { visible: v, onClose: () => undefined, onSelect: () => undefined })],
    ['DatePickerSheet', (v) => createElement(DatePickerSheet, { visible: v, date: new Date(NOW), onSelect: () => undefined, onClose: () => undefined })],
    ['TimePickerSheet', (v) => createElement(TimePickerSheet, { visible: v, date: new Date(NOW), onSelect: () => undefined, onClose: () => undefined })],
    ['OptionSheet', (v) => createElement(OptionSheet, { visible: v, title: 'x', options: [], onClose: () => undefined })],
    ['AmountKeypadSheet', (v) => createElement(AmountKeypadSheet, { visible: v, title: 'x', expression: '', onDone: () => undefined, onClose: () => undefined })],
  ])('%s dismisses the keyboard when it opens, not while hidden', (_name, make) => {
    const { before, after } = opens(make);
    expect(before).toBe(0);
    expect(after).toBeGreaterThan(0);
  });

  it('CategoryFilterDropdown dismisses the keyboard when its sheet opens', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(createElement(CategoryFilterDropdown, { value: 'All', categories: ['Food'], onChange: () => undefined }));
    });
    mounted.push(r);
    expect(dismiss).not.toHaveBeenCalled();
    const field = r.root.findAll((n) => n.props.testID === 'category-filter' && typeof n.props.onPress === 'function')[0];
    act(() => field.props.onPress());
    expect(dismiss).toHaveBeenCalled();
  });

  it.each<[string, (v: boolean) => ReactElement]>([
    ['GoalEntrySheet', (v) => createElement(GoalEntrySheet, { visible: v, goalId: 'g1', kind: 'deposit', onClose: () => undefined })],
    ['IncomeCategorySheet', (v) => createElement(IncomeCategorySheet, { visible: v, onClose: () => undefined, onAdded: () => undefined })],
  ])('%s has a text field and leaves the keyboard alone', (_name, make) => {
    const { after } = opens(make);
    expect(after).toBe(0);
  });
});
