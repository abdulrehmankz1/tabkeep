import { createElement } from 'react';
import { Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: string) => mockSafePush(href),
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

import Goals from '../../app/goals';
import { GoalEntrySheet } from '../components/goals/GoalEntrySheet';
import { goalOptionSize, GOAL_OPTION_COLUMNS } from '../components/goals/GoalAppearancePicker';
import { GoalDetailSkeleton, GoalsSkeleton } from '../components/goals/GoalSkeletons';
import { goalsRowMeta } from '../components/goals/GoalsSettingsRow';
import { t } from '../i18n';
import type { AccountItem } from '../lib/accountBalance';
import {
  exceedsBalance,
  goalColorOrDefault,
  goalIconOrDefault,
  goalsOverview,
  groupGoalEntriesByDay,
  justReached,
  withdrawIssue,
} from '../lib/goalMeta';
import { goalProgress, type GoalEntryItem, type GoalItem } from '../lib/goalProgress';
import { haptics } from '../lib/haptics';
import { formatAmount } from '../lib/money';
import { useAccountsStore } from '../store/useAccountsStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { minTouchTarget, spacing } from '../theme';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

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

function entry(over: Partial<GoalEntryItem> = {}): GoalEntryItem {
  const occurredAt = over.occurredAt ?? NOW - DAY;
  const d = new Date(occurredAt);
  return {
    id: `e${Math.random()}`,
    goalId: 'g1',
    accountId: 'primary',
    kind: 'deposit',
    amount: 10_000,
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    time: '12:00 PM',
    occurredAt,
    createdAt: occurredAt,
    ...over,
  };
}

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

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

afterEach(() => {
  act(() => {
    while (mounted.length) mounted.pop()?.unmount();
  });
});

function byTestId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
}

function press(r: ReactTestRenderer, label: string) {
  const node = r.root.find(
    (n: ReactTestInstance) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
  act(() => {
    node.props.onPress();
  });
}

describe('goal meta helpers', () => {
  it('summarises active goals and keeps completed, archived and binned apart', () => {
    const goals = [
      goal({ id: 'a', targetAmount: 100_000, targetDate: NOW + 60 * DAY }),
      goal({ id: 'b', targetAmount: 50_000 }),
      goal({ id: 'c', status: 'completed', completedAt: NOW - DAY }),
      goal({ id: 'd', status: 'archived' }),
      goal({ id: 'e', deletedAt: NOW }),
    ];
    const entries = [
      entry({ goalId: 'a', amount: 30_000 }),
      entry({ goalId: 'a', kind: 'withdraw', amount: 5_000 }),
      entry({ goalId: 'b', amount: 50_000 }),
      entry({ goalId: 'c', amount: 20_000 }),
      entry({ goalId: 'e', amount: 99_000 }),
    ];
    const o = goalsOverview(goals, entries, NOW);
    expect(o.active.map((r) => r.goal.id)).toEqual(['a', 'b']);
    expect(o.done.map((r) => r.goal.id).sort()).toEqual(['c', 'd']);
    expect(o.totalSaved).toBe(75_000);
    expect(o.totalTarget).toBe(150_000);
    expect(o.fraction).toBeCloseTo(0.5);
    expect(o.active[1].progress.isReached).toBe(true);
  });

  it('groups history by day, newest first, with a signed daily net', () => {
    const days = groupGoalEntriesByDay([
      entry({ occurredAt: NOW - 2 * DAY, amount: 1_000 }),
      entry({ occurredAt: NOW, amount: 4_000 }),
      entry({ occurredAt: NOW + 1000, kind: 'withdraw', amount: 1_500 }),
      entry({ occurredAt: NOW, amount: 9_999, deletedAt: NOW }),
    ]);
    expect(days).toHaveLength(2);
    expect(days[0].entries).toHaveLength(2);
    expect(days[0].net).toBe(2_500);
    expect(days[1].net).toBe(1_000);
  });

  it('blocks withdrawals above the saved amount and warns on deposits above the balance', () => {
    expect(withdrawIssue(0, 500)).toBe('empty');
    expect(withdrawIssue(600, 500)).toBe('tooMuch');
    expect(withdrawIssue(500, 500)).toBeNull();
    expect(exceedsBalance(600, 500)).toBe(true);
    expect(exceedsBalance(500, 500)).toBe(false);
    expect(exceedsBalance(100, -10)).toBe(true);
  });

  it('detects the moment a goal reaches its target', () => {
    const g = goal({ targetAmount: 10_000 });
    const before = goalProgress(g, [entry({ amount: 5_000 })], NOW);
    const after = goalProgress(g, [entry({ amount: 5_000 }), entry({ amount: 5_000 })], NOW);
    expect(justReached(before, after)).toBe(true);
    expect(justReached(after, after)).toBe(false);
    expect(justReached(undefined, after)).toBe(false);
  });

  it('falls back to safe icon and colour values', () => {
    expect(goalIconOrDefault('nope')).toBe('gift');
    expect(goalIconOrDefault('car')).toBe('car');
    expect(goalColorOrDefault('#000000')).toBe('#8FB3E0');
    expect(goalColorOrDefault('#E3B35E')).toBe('#E3B35E');
  });

  it('sizes picker cells to fill the measured width', () => {
    const width = 350;
    const size = goalOptionSize(width);
    expect(size * GOAL_OPTION_COLUMNS + spacing.sm * (GOAL_OPTION_COLUMNS - 1)).toBeLessThanOrEqual(
      width,
    );
    expect(
      width - (size * GOAL_OPTION_COLUMNS + spacing.sm * (GOAL_OPTION_COLUMNS - 1)),
    ).toBeLessThan(GOAL_OPTION_COLUMNS);
    expect(goalOptionSize(100)).toBe(minTouchTarget);
  });

  it('builds the Account tab subtitle', () => {
    expect(goalsRowMeta(t, 0, 0)).toBe(t('goals.row.none'));
    expect(goalsRowMeta(t, 2, 150_000)).toBe(
      `${t('goals.summary.active', { count: 2 })} · ${t('goals.row.subtitle', { saved: formatAmount(150_000) })}`,
    );
  });
});

describe('goal skeletons', () => {
  it('render the list and detail layouts', () => {
    const list = render(<GoalsSkeleton />);
    expect(byTestId(list, 'skeleton-goals')).toHaveLength(1);
    expect(byTestId(list, 'skeleton-goals-summary')).toHaveLength(1);
    expect(byTestId(list, 'skeleton-goals-card')).toHaveLength(3);
    const detail = render(<GoalDetailSkeleton />);
    expect(byTestId(detail, 'skeleton-goal-summary')).toHaveLength(1);
    expect(byTestId(detail, 'skeleton-goal-actions')).toHaveLength(1);
    expect(byTestId(detail, 'skeleton-goal-row')).toHaveLength(3);
  });
});

describe('goals list screen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockSafePush.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  function mount() {
    const r = render(<Goals />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    return r;
  }

  it('shows the empty state with a create button', () => {
    useGoalsStore.setState({ goals: [], entries: [], hydrated: true });
    const r = mount();
    expect(texts(r)).toContain(t('goals.empty.title'));
    press(r, t('goals.empty.cta'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-goal');
  });

  it('lists active goals and keeps completed goals collapsed', () => {
    useGoalsStore.setState({
      goals: [goal(), goal({ id: 'g2', name: 'Bike', status: 'completed', completedAt: NOW })],
      entries: [entry({ amount: 25_000 })],
      hydrated: true,
    });
    const r = mount();
    expect(byTestId(r, 'goal-card-g1')).toHaveLength(1);
    expect(byTestId(r, 'goal-done-g2')).toHaveLength(0);
    press(r, t('goals.completedShow'));
    expect(byTestId(r, 'goal-done-g2')).toHaveLength(1);
    press(r, t('goals.new'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-goal');
  });
});

describe('add money and withdraw sheet', () => {
  const mockAddEntry = jest.fn().mockResolvedValue('new');

  beforeEach(() => {
    mockAddEntry.mockClear();
    (haptics.warning as jest.Mock).mockClear();
    useAccountsStore.setState({ accounts: [primary], transfers: [], links: new Map() });
    useGoalsStore.setState({
      goals: [goal()],
      entries: [entry({ amount: 2_000 })],
      hydrated: true,
      addEntry: mockAddEntry,
    });
  });

  function typeAmount(r: ReactTestRenderer, digits: string) {
    for (const d of digits) press(r, d);
  }

  it('refuses a withdrawal larger than the saved amount', async () => {
    const r = render(
      <GoalEntrySheet visible goalId="g1" kind="withdraw" onClose={() => undefined} />,
    );
    typeAmount(r, '30');
    expect(byTestId(r, 'goal-entry-error')).toHaveLength(1);
    expect(haptics.warning).toHaveBeenCalled();
    const save = r.root.find(
      (n) => n.props.testID === 'goal-entry-save' && typeof n.props.onPress === 'function',
    );
    await act(async () => {
      await save.props.onPress();
    });
    expect(mockAddEntry).not.toHaveBeenCalled();
  });

  it('warns but still saves a deposit above the account balance', async () => {
    const onClose = jest.fn();
    const r = render(<GoalEntrySheet visible goalId="g1" kind="deposit" onClose={onClose} />);
    typeAmount(r, '80');
    expect(byTestId(r, 'goal-entry-warning')).toHaveLength(1);
    const save = r.root.find(
      (n) => n.props.testID === 'goal-entry-save' && typeof n.props.onPress === 'function',
    );
    await act(async () => {
      await save.props.onPress();
    });
    expect(mockAddEntry).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ accountId: 'primary', kind: 'deposit', amount: 8_000 }),
    );
    expect(onClose).toHaveBeenCalled();
  });
});
