import { createElement, ReactElement } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const INSET_BOTTOM = 48;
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
    useSafeAreaInsets: () => ({ top: 0, bottom: 48, left: 0, right: 0 }),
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

import AddGoal from '../../app/add-goal';
import Bin from '../../app/bin';
import Goals from '../../app/goals';
import IncomeDetail from '../../app/income/[id]';
import IncomeList from '../../app/income-list';
import { AccountPickerSheet } from '../components/accounts/AccountPickerSheet';
import { MarkBoughtSheet } from '../components/goals/MarkBoughtSheet';
import { Chip } from '../components/ui/Chip';
import type { AccountItem } from '../lib/accountBalance';
import type { GoalItem } from '../lib/goalProgress';
import type { IncomeItem } from '../lib/incomeTotals';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { usePeopleStore } from '../store/usePeopleStore';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

function account(id: string, over: Partial<AccountItem> = {}): AccountItem {
  return {
    id,
    name: id,
    kind: 'bank',
    icon: 'wallet',
    color: '#8FB3E0',
    openingBalance: 0,
    balanceStartAt: NOW - 30 * DAY,
    isDefault: id === 'a0',
    archived: false,
    sortOrder: 0,
    createdAt: NOW - 30 * DAY,
    ...over,
  };
}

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

const incomeItem = {
  id: 'i1',
  accountId: 'a0',
  amount: 20_000,
  category: 'Salary',
  note: 'pay',
  date: '2026-06-14',
  time: '9:00 AM',
  occurredAt: NOW - DAY,
  source: 'manual',
  createdAt: NOW - DAY,
} as IncomeItem;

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

function byTestId(r: ReactTestRenderer, id: string): ReactTestInstance {
  const node = r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0];
  expect(node).toBeDefined();
  return node;
}

function pressedStyle(node: ReactTestInstance, pressed: boolean) {
  expect(typeof node.props.style).toBe('function');
  return StyleSheet.flatten(node.props.style({ pressed }));
}

function scrollBottomPadding(r: ReactTestRenderer): number {
  const scroll = r.root.findAllByType(ScrollView)[0];
  expect(scroll).toBeDefined();
  return StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom as number;
}

beforeEach(() => {
  mockParams = {};
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  useAccountsStore.setState({
    accounts: Array.from({ length: 20 }, (_, i) => account(`a${i}`, { sortOrder: i })),
    transfers: [],
    links: new Map(),
    hydrated: true,
  });
  useIncomeStore.setState({ incomes: [incomeItem], hydrated: true });
  useGoalsStore.setState({
    goals: [goal(), goal({ id: 'g2', name: 'Phone', status: 'completed', completedAt: NOW - DAY })],
    entries: [],
    hydrated: true,
  });
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('sheet content stays reachable', () => {
  it('scrolls the account picker so 20 accounts and Add account fit above the gesture bar', () => {
    const r = render(
      createElement(AccountPickerSheet, {
        visible: true,
        onClose: () => undefined,
        onSelect: () => undefined,
        onAddAccount: () => undefined,
      }),
    );
    const scrolls = r.root.findAllByType(ScrollView);
    expect(scrolls).toHaveLength(1);
    const inside = scrolls[0].findAll(
      (n) => n.props.testID === 'account-option-add' && typeof n.type !== 'string',
    );
    expect(inside.length).toBeGreaterThan(0);
  });
});

describe('long names cannot push a chip past its border', () => {
  it('lets the chip label shrink and ellipsize', () => {
    const r = render(
      createElement(Chip, { label: 'Meezan Bank Current Account', icon: 'wallet', onPress: () => undefined }),
    );
    const label = r.root.findAllByType(Text).find((n) => n.props.children === 'Meezan Bank Current Account');
    expect(label).toBeDefined();
    expect(StyleSheet.flatten(label!.props.style).flexShrink).toBe(1);
  });
});

describe('scroll content clears the bottom inset', () => {
  it('income list', () => {
    const r = render(createElement(IncomeList));
    expect(scrollBottomPadding(r)).toBeGreaterThanOrEqual(INSET_BOTTOM + 16);
  });

  it('income detail', () => {
    mockParams = { id: 'i1' };
    const r = render(createElement(IncomeDetail));
    expect(scrollBottomPadding(r)).toBeGreaterThanOrEqual(INSET_BOTTOM + 16);
  });

  it('bin', () => {
    useExpensesStore.setState({
      expenses: [],
      purgeExpiredBinItems: jest.fn().mockResolvedValue(undefined),
    } as never);
    usePeopleStore.setState({
      people: [],
      purgeExpiredBinItems: jest.fn().mockResolvedValue(undefined),
    } as never);
    const r = render(createElement(Bin));
    expect(scrollBottomPadding(r)).toBeGreaterThanOrEqual(INSET_BOTTOM + 16);
  });
});

describe('pressable rows show a pressed state', () => {
  it('goals completed toggle', () => {
    const r = render(createElement(Goals));
    const node = byTestId(r, 'goals-done-toggle');
    expect(pressedStyle(node, true)).not.toEqual(pressedStyle(node, false));
  });

  it('add goal date clear button', () => {
    mockParams = { id: 'g1' };
    const r = render(createElement(AddGoal));
    const node = byTestId(r, 'goal-date-clear');
    expect(pressedStyle(node, true)).not.toEqual(pressedStyle(node, false));
  });

  it('mark bought record toggle row', () => {
    useGoalsStore.setState({ goals: [goal()], entries: [], hydrated: true });
    const r = render(
      createElement(MarkBoughtSheet, { visible: true, goalId: 'g1', onClose: () => undefined }),
    );
    const node = byTestId(r, 'goal-bought-toggle');
    expect(pressedStyle(node, true)).not.toEqual(pressedStyle(node, false));
  });
});
