import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

const mockPush = jest.fn();

jest.mock('../lib/navGuard', () => ({ safePush: (href: string) => mockPush(href) }));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/motion/PressableScale', () => {
  const { Pressable } = require('react-native');
  return { PressableScale: (p: object) => require('react').createElement(Pressable, p) };
});
jest.mock('../components/motion/EnterView', () => {
  const { View } = require('react-native');
  return { EnterView: ({ children, style }: { children: unknown; style: unknown }) => require('react').createElement(View, { style }, children) };
});
jest.mock('../components/motion/useSystemReduceMotion', () => ({ useSystemReduceMotion: () => true }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    useReducedMotion: () => true,
    useSharedValue: (v: number) => ({ value: v }),
    useAnimatedStyle: () => ({}),
    withTiming: (v: unknown) => v,
    withSpring: (v: unknown) => v,
    cancelAnimation: () => undefined,
    Easing: { bezier: () => ({}) },
  };
});

import type { MockExpense } from '../data/mockExpenses';
import { SpendFacts } from '../components/home/SpendFacts';
import { EmptyState } from '../components/ui/EmptyState';
import { dictionaries } from '../i18n';
import {
  DAILY_AVERAGE_ROUTE,
  dailyAverageBreakdown,
  dayListRoute,
  expensesOnDate,
} from '../lib/dailySpend';
import { safePush } from '../lib/navGuard';

function exp(id: string, date: string, amount: number, deletedAt?: number): MockExpense {
  return { id, note: id, time: '', dateGroup: '', date, amount: -amount, color: '#000', icon: 'tag', category: 'Food', deletedAt };
}

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

function text(r: ReactTestRenderer): string {
  return JSON.stringify(r.toJSON());
}

beforeEach(() => mockPush.mockClear());

describe('daily spend helpers', () => {
  const list = [
    exp('a', '2026-12-11', 5000),
    exp('b', '2026-12-11', 2500),
    exp('c', '2026-12-10', 9000),
    exp('d', '2026-12-11', 7000, 123),
    exp('e', '2026-11-11', 4000),
  ];

  it('today filter keeps only live expenses dated today', () => {
    expect(expensesOnDate(list, '2026-12-11').map((e) => e.id)).toEqual(['a', 'b']);
    expect(expensesOnDate(list, '2026-12-12')).toEqual([]);
  });

  it('today filter only reads expenses, so people entries never count', () => {
    const people = [{ id: 'p', date: '2026-12-11', amount: 99999, direction: 'gave' }];
    const onlyExpenses = expensesOnDate(list, '2026-12-11');
    expect(onlyExpenses.some((e) => people.some((p) => p.id === e.id))).toBe(false);
    expect(onlyExpenses.reduce((s, e) => s + Math.abs(e.amount), 0)).toBe(7500);
  });

  it('breaks down the daily average for the month so far', () => {
    const b = dailyAverageBreakdown(list, '2026-12-11');
    expect(b.monthTotal).toBe(16500);
    expect(b.daysCounted).toBe(11);
    expect(b.daysInMonth).toBe(31);
    expect(b.activeDays).toBe(2);
    expect(b.average).toBe(1500);
    expect(b.highest).toEqual({ date: '2026-12-10', total: 9000 });
    expect(b.lowest).toEqual({ date: '2026-12-11', total: 7500 });
  });

  it('handles an empty month', () => {
    const b = dailyAverageBreakdown([], '2026-02-01');
    expect(b).toMatchObject({ monthTotal: 0, average: 0, daysCounted: 1, daysInMonth: 28, highest: null, lowest: null });
  });
});

describe('SpendFacts tiles', () => {
  it('navigate to the today list and the daily average screen', () => {
    const r = render(
      createElement(SpendFacts, {
        todayTotal: 0,
        dailyAverage: 2747700,
        onOpenToday: () => safePush(dayListRoute('2026-12-11')),
        onOpenAverage: () => safePush(DAILY_AVERAGE_ROUTE),
      }),
    );
    const today = r.root.findAll((n) => n.props.testID === 'spend-fact-today' && n.props.accessibilityRole === 'button')[0];
    const average = r.root.findAll((n) => n.props.testID === 'spend-fact-average' && n.props.accessibilityRole === 'button')[0];
    expect(today.props.accessibilityRole).toBe('button');
    act(() => today.props.onPress());
    act(() => average.props.onPress());
    expect(mockPush).toHaveBeenNthCalledWith(1, '/expense-list?date=2026-12-11');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/daily-average');
  });
});

describe('today empty state', () => {
  it('renders the friendly copy and the add expense action', () => {
    const onPress = jest.fn();
    const r = render(
      createElement(EmptyState, {
        icon: 'receipt',
        title: dictionaries.en['home.today.emptyTitle'],
        body: dictionaries.en['home.today.emptyBody'],
        ctaLabel: dictionaries.en['home.today.addExpense'],
        onPress,
      }),
    );
    const out = text(r);
    expect(out).toContain('No expenses today');
    expect(out).toContain('Add expense');
    const button = r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0];
    act(() => button.props.onPress());
    expect(onPress).toHaveBeenCalled();
  });

  it('has matching en and ur keys for the new copy', () => {
    const keys = Object.keys(dictionaries.en).filter((k) => /^home\.(facts|today|day|avg)\./.test(k));
    expect(keys.length).toBeGreaterThan(10);
    for (const k of keys) expect(dictionaries.ur[k]).toBeTruthy();
    expect(dictionaries.ur['home.today.emptyTitle']).toBe('Aaj koi kharcha nahi hua');
  });
});
