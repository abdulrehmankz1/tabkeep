import { createElement } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: jest.fn() },
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({ safePush: jest.fn(), safeBack: jest.fn(), safeReplace: jest.fn() }));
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
jest.mock('react-native-calendars', () => ({ Calendar: () => null, LocaleConfig: { locales: {} } }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));

import GoalDetail from '../../app/goal/[id]';
import Goals from '../../app/goals';
import { AccountActivityList } from '../components/accounts/AccountActivityList';
import { GOAL_BAR_HEIGHT, GOAL_SUMMARY_BAR } from '../components/goals';
import { DailyStrip } from '../components/reports/DailyStrip';
import { GroupHeader } from '../components/ui/GroupHeader';
import type { MockExpense } from '../data/mockExpenses';
import { t } from '../i18n';
import type { ActivityDay } from '../lib/accountActivity';
import type { AccountItem } from '../lib/accountBalance';
import { formatDisplayDate } from '../lib/dateGroup';
import type { GoalEntryItem, GoalItem } from '../lib/goalProgress';
import { formatAmount } from '../lib/money';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { darkColors, textStyles } from '../theme';

const NOW = new Date(2026, 11, 10, 12, 0).getTime();
const DAY = 86_400_000;

const primary: AccountItem = {
  id: 'primary',
  name: 'Primary',
  kind: 'cash',
  icon: 'wallet',
  color: '#A9B0A8',
  openingBalance: 5_000,
  balanceStartAt: 0,
  isDefault: true,
  archived: false,
  sortOrder: 0,
  createdAt: 0,
};

function goal(over: Partial<GoalItem> = {}): GoalItem {
  return {
    id: 'g1',
    name: 'Phone',
    icon: 'phone',
    color: '#8FB3E0',
    targetAmount: 100_000,
    status: 'active',
    createdAt: NOW - 10 * DAY,
    ...over,
  };
}

const deposit: GoalEntryItem = {
  id: 'e1',
  goalId: 'g1',
  accountId: 'primary',
  kind: 'deposit',
  amount: 20_000,
  date: '2026-12-10',
  time: '12:00 PM',
  occurredAt: NOW,
  createdAt: NOW,
};

function seed(goals: GoalItem[] = [goal()], entries: GoalEntryItem[] = [deposit]) {
  useAccountsStore.setState({ accounts: [primary], transfers: [], links: new Map(), hydrated: true });
  useIncomeStore.setState({ incomes: [] });
  useExpensesStore.setState({ expenses: [] } as never);
  useGoalsStore.setState({ goals, entries, hydrated: true });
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

function host(r: ReactTestRenderer, id: string): ReactTestInstance {
  return r.root.find((n) => n.props.testID === id && typeof n.type === 'string');
}

function textsIn(node: ReactTestInstance): ReactTestInstance[] {
  return node.findAllByType(Text);
}

function flat(node: ReactTestInstance) {
  return StyleSheet.flatten(node.props.style);
}

function pressLabel(r: ReactTestRenderer, label: string) {
  const node = r.root.find(
    (n) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
  act(() => {
    node.props.onPress();
  });
}

function expectDayHeader(node: ReactTestInstance, title: string, total: string) {
  const [label, amount] = textsIn(node);
  expect(label.props.children).toBe(title);
  expect(amount.props.children).toBe(total);
  expect(flat(label).fontSize).toBe(textStyles.label.fontSize);
  expect(flat(label).color).toBe(darkColors.textSecondary);
  expect(flat(amount).fontSize).toBe(textStyles.numericSmall.fontSize);
  expect(flat(amount).color).toBe(darkColors.textSecondary);
}

beforeEach(() => {
  mockParams = {};
  useSettingsStore.setState({ language: 'en' });
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('day headers share the small grey Home style', () => {
  it('GroupHeader day variant uses label text and a grey total', () => {
    const r = render(
      createElement(GroupHeader, { variant: 'day', title: 'Today', total: 'Rs. 500', testID: 'day' }),
    );
    const node = host(r, 'day');
    expectDayHeader(node, 'Today', 'Rs. 500');
    expect(node.props.accessibilityRole).toBe('header');
    expect(node.props.accessibilityLabel).toBe('Today, Rs. 500');
  });

  it('account activity keeps a positive day total grey, not green', () => {
    useSettingsStore.setState({ language: 'en' });
    const day: ActivityDay<MockExpense> = { key: '2026-12-09', net: 1_250.5, entries: [] };
    const r = render(createElement(AccountActivityList, { days: [day], accounts: [primary] }));
    const node = host(r, 'account-day-2026-12-09');
    const [label, amount] = textsIn(node);
    expect(flat(label).color).toBe(darkColors.textSecondary);
    expect(flat(label).fontSize).toBe(textStyles.label.fontSize);
    expect(flat(amount).color).toBe(darkColors.textSecondary);
    expect(flat(amount).color).not.toBe(darkColors.moneyIn);
  });

  it('goal history uses the same day header', () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    const node = host(r, 'goal-day-2026-12-10');
    const [label, amount] = textsIn(node);
    expect(flat(label).fontSize).toBe(textStyles.label.fontSize);
    expect(flat(label).color).toBe(darkColors.textSecondary);
    expect(amount.props.children).toBe(`+ ${formatAmount(20_000)}`);
    expect(flat(amount).color).toBe(darkColors.textSecondary);
  });
});

describe('goal detail', () => {
  it('draws the progress bar inside the summary card', () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    const card = flat(host(r, 'goal-summary'));
    const bar = flat(host(r, 'goal-progress'));
    expect(bar.position).toBe('absolute');
    expect(bar.bottom).toBe(GOAL_SUMMARY_BAR.bottom);
    expect(bar.left).toBe(GOAL_SUMMARY_BAR.inset);
    expect(bar.right).toBe(GOAL_SUMMARY_BAR.inset);
    expect(card.paddingBottom).toBe(
      GOAL_SUMMARY_BAR.bottom + GOAL_BAR_HEIGHT + GOAL_SUMMARY_BAR.gap,
    );
  });

  it('keeps Edit goal in the menu only, not as a second header icon', () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    const editButtons = () =>
      r.root.findAll(
        (n) =>
          n.props.accessibilityLabel === t('goals.detail.edit') &&
          typeof n.props.onPress === 'function' &&
          typeof n.type !== 'string',
      );
    expect(editButtons()).toHaveLength(0);
    pressLabel(r, t('goals.detail.more'));
    expect(editButtons().length).toBeGreaterThan(0);
  });

  it('the entry sheet shows what, how much and when', () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    const row = r.root.find(
      (n) => n.props.testID === 'goal-entry-e1' && typeof n.props.onPress === 'function',
    );
    act(() => {
      row.props.onPress();
    });
    const summary = `Deposit ${formatAmount(20_000)}, ${formatDisplayDate(new Date(NOW), 'en')}`;
    expect(t('goals.detail.entrySummary.deposit', { amount: formatAmount(20_000), date: formatDisplayDate(new Date(NOW), 'en') })).toBe(summary);
    const all = r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
    expect(all).toContain(summary);
  });

  it('speaks Roman Urdu with the English deposit/withdraw words', () => {
    act(() => {
      useSettingsStore.setState({ language: 'ur' });
    });
    expect(t('goals.detail.entrySummary.deposit', { amount: 'Rs. 1', date: 'x' })).toBe('Deposit Rs. 1, x');
    expect(t('goals.detail.entrySummary.withdraw', { amount: 'Rs. 1', date: 'x' })).toBe('Withdraw Rs. 1, x');
  });
});

describe('goals list', () => {
  it('summary progress bar sits inside the summary card', () => {
    seed();
    const r = render(createElement(Goals));
    const bar = flat(host(r, 'goals-summary-bar'));
    expect(bar.position).toBe('absolute');
    expect(bar.bottom).toBe(GOAL_SUMMARY_BAR.bottom);
  });

  it('the Completed toggle uses the same small grey label as Archived on Accounts', () => {
    seed([goal(), goal({ id: 'g2', name: 'Bike', status: 'completed', completedAt: NOW })]);
    const r = render(createElement(Goals));
    const toggle = r.root.find(
      (n) => n.props.testID === 'goals-done-toggle' && typeof n.type !== 'string',
    );
    const [label] = textsIn(toggle);
    expect([label.props.children].flat().join('')).toBe(`${t('goals.completedSection')} · 1`);
    expect(flat(label).fontSize).toBe(textStyles.label.fontSize);
    expect(flat(label).color).toBe(darkColors.textSecondary);
  });
});

describe('daily spending chart', () => {
  const todayKey = '2026-12-10';

  it('shows one lime today marker when today has no spending', () => {
    const totals = new Map([['2026-12-05', 900]]);
    const r = render(
      createElement(DailyStrip, { monthOffset: 0, totalsByDate: totals, todayKey, onOpenDay: jest.fn() }),
    );
    const lime = r.root.findAll(
      (n) =>
        typeof n.type === 'string' &&
        n.props.testID !== 'daily-strip-legend' &&
        flat(n)?.backgroundColor === darkColors.chartToday &&
        flat(n)?.width !== 8,
    );
    expect(lime).toHaveLength(1);
    expect(lime[0].props.testID).toBe('daily-today-marker');
    expect(flat(host(r, 'daily-empty-today')).backgroundColor).not.toBe(darkColors.chartToday);
  });

  it('centres the Today label under its bar', () => {
    const r = render(
      createElement(DailyStrip, { monthOffset: 0, totalsByDate: new Map(), todayKey, onOpenDay: jest.fn() }),
    );
    const label = flat(host(r, 'daily-axis-today'));
    expect(label.textAlign).toBe('center');
    expect(label.right).toBeUndefined();
    expect(typeof label.left).toBe('string');
    expect(label.marginLeft).toBe(-(label.width as number) / 2);
  });
});
