import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn() },
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/SyncStatusPill', () => ({ SyncStatusPill: () => null, SyncDot: () => null }));

import { DailyStrip } from '../components/reports/DailyStrip';
import {
  axisTicks,
  buildChartDays,
  buildWindowDays,
  dayMarks,
  dayTone,
  lowDay,
  WINDOW_DAYS,
} from '../components/reports/strip';
import { spendTotalsByDate } from '../lib/dailySpend';
import type { MockExpense } from '../data/mockExpenses';
import { useSettingsStore } from '../store/useSettingsStore';
import { darkColors } from '../theme';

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
    useSettingsStore.setState({ language: 'en' });
  });
});

function texts(r: ReactTestRenderer): string[] {
  return r.root
    .findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string')
    .map((n) => n.props.children as string);
}

function byTestId(r: ReactTestRenderer, id: string): ReactTestInstance[] {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
}

describe('rolling daily window', () => {
  it('ends on today and crosses into the previous month mid-month', () => {
    const days = buildWindowDays('2026-12-11', new Map([['2026-11-20', 500]]));
    expect(days).toHaveLength(WINDOW_DAYS);
    expect(days[0].date).toBe('2026-11-12');
    expect(days[days.length - 1].date).toBe('2026-12-11');
    expect(days.find((d) => d.date === '2026-11-20')?.total).toBe(500);
    expect(days.find((d) => d.date === '2026-12-01')?.day).toBe(1);
  });

  it('covers the whole previous month on the first of the month', () => {
    const days = buildWindowDays('2026-12-01', new Map());
    expect(days[0].date).toBe('2026-11-02');
    expect(days[29].date).toBe('2026-12-01');
    expect(new Set(days.map((d) => d.date)).size).toBe(30);
  });

  it('crosses a year boundary and handles leap years', () => {
    expect(buildWindowDays('2027-01-05', new Map())[0].date).toBe('2026-12-07');
    const leap = buildWindowDays('2028-03-01', new Map()).map((d) => d.date);
    expect(leap).toContain('2028-02-29');
    expect(leap[0]).toBe('2028-02-01');
    const plain = buildWindowDays('2027-03-01', new Map()).map((d) => d.date);
    expect(plain).not.toContain('2027-02-29');
    expect(plain[0]).toBe('2027-01-31');
  });

  it('yields consecutive unique local dates across DST changes', () => {
    for (const today of ['2026-03-20', '2026-04-05', '2026-11-10', '2026-10-30']) {
      const days = buildWindowDays(today, new Map());
      for (let i = 1; i < days.length; i++) {
        const a = new Date(`${days[i - 1].date}T12:00:00Z`).getTime();
        const b = new Date(`${days[i].date}T12:00:00Z`).getTime();
        expect(b - a).toBe(86400000);
      }
      expect(days[days.length - 1].date).toBe(today);
    }
  });

  it('uses the window for the current month and full months for past months', () => {
    expect(buildChartDays(0, '2026-12-11', new Map()).map((d) => d.date).slice(-1)).toEqual(['2026-12-11']);
    expect(buildChartDays(0, '2026-12-11', new Map())).toHaveLength(30);
    const nov = buildChartDays(1, '2026-12-11', new Map());
    expect(nov).toHaveLength(30);
    expect(nov[0].date).toBe('2026-11-01');
    expect(nov[29].date).toBe('2026-11-30');
    expect(buildChartDays(10, '2026-12-11', new Map())).toHaveLength(28);
  });
});

describe('highest, lowest and today', () => {
  const days = buildWindowDays(
    '2026-12-11',
    new Map([
      ['2026-11-05', 99999],
      ['2026-11-20', 300],
      ['2026-12-04', 8584],
      ['2026-12-11', 1200],
    ]),
  );

  it('ranks only within the displayed days', () => {
    const marks = dayMarks(days);
    expect(marks).toEqual({ high: '2026-12-04', low: '2026-11-20' });
    expect(dayTone('2026-12-04', marks)).toBe('high');
    expect(dayTone('2026-11-20', marks)).toBe('low');
    expect(dayTone('2026-12-11', marks)).toBe('neutral');
    expect(dayTone('2026-12-10', marks)).toBe('neutral');
  });

  it('skips zero days for the lowest and avoids a lone day being both', () => {
    expect(lowDay(buildWindowDays('2026-12-11', new Map()))).toBeNull();
    const single = dayMarks(buildWindowDays('2026-12-11', new Map([['2026-12-02', 400]])));
    expect(single).toEqual({ high: '2026-12-02', low: null });
    const tied = dayMarks(buildWindowDays('2026-12-11', new Map([['2026-12-02', 400], ['2026-12-03', 400]])));
    expect(tied.low).toBeNull();
  });
});

describe('axis ticks', () => {
  it('labels the month boundary and ends with today', () => {
    const days = buildWindowDays('2026-12-11', new Map());
    const ticks = axisTicks(days, '2026-12-11');
    expect(ticks[0]).toMatchObject({ index: 0, date: '2026-11-12', withMonth: true });
    expect(ticks[ticks.length - 1]).toMatchObject({ index: 29, today: true });
    const boundary = ticks.find((t) => t.date === '2026-12-01');
    expect(boundary?.withMonth).toBe(true);
    for (let i = 1; i < ticks.length; i++) expect(ticks[i].index - ticks[i - 1].index).toBeGreaterThanOrEqual(6);
  });

  it('keeps plain day numbers for a past month', () => {
    const days = buildChartDays(1, '2026-12-11', new Map());
    const ticks = axisTicks(days, '2026-12-11');
    expect(ticks.map((t) => t.date.slice(8))).toEqual(['01', '08', '15', '22', '29']);
    expect(ticks.every((t) => !t.withMonth && !t.today)).toBe(true);
  });
});

describe('spendTotalsByDate', () => {
  it('sums spending per day across months and skips binned entries', () => {
    const expenses = [
      { id: 'a', date: '2026-11-30', amount: 500 },
      { id: 'b', date: '2026-11-30', amount: -200 },
      { id: 'c', date: '2026-12-01', amount: 100, deletedAt: '2026-12-02' },
    ] as unknown as MockExpense[];
    const totals = spendTotalsByDate(expenses);
    expect(totals.get('2026-11-30')).toBe(700);
    expect(totals.has('2026-12-01')).toBe(false);
  });
});

describe('DailyStrip', () => {
  const today = new Date();
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayKey = iso(today);
  const back = (n: number) => iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n));
  const totals = new Map([
    [back(20), 900],
    [back(5), 8584],
    [back(2), 150],
    [todayKey, 400],
  ]);

  it('renders 30 bars with highlights, a today marker and the legend', () => {
    const r = render(createElement(DailyStrip, { monthOffset: 0, totalsByDate: totals, todayKey, onOpenDay: jest.fn() }));
    const bars = r.root.findAll((n) => typeof n.type === 'string' && /^daily-bar-/.test(n.props.testID ?? ''));
    expect(bars).toHaveLength(30);
    expect(byTestId(r, 'daily-bar-high')).toHaveLength(1);
    expect(byTestId(r, 'daily-bar-low')).toHaveLength(1);
    expect(byTestId(r, 'daily-bar-neutral-today')).toHaveLength(1);
    expect(byTestId(r, 'daily-today-marker')).toHaveLength(1);
    const marker = StyleSheet.flatten(byTestId(r, 'daily-today-marker')[0].props.style);
    expect(marker.backgroundColor).toBe(darkColors.chartToday);
    expect(byTestId(r, 'daily-strip-legend')).toHaveLength(1);
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['High', 'Low', 'Today', 'Tap a bar to see that day.']));
  });

  it('hides the today legend for a past month and speaks Roman Urdu', () => {
    act(() => {
      useSettingsStore.setState({ language: 'ur' });
    });
    const r = render(createElement(DailyStrip, { monthOffset: 1, totalsByDate: totals, todayKey, onOpenDay: jest.fn() }));
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['High', 'Low', 'Din dekhne ke liye bar dabayein.']));
    expect(all).not.toContain('Today');
    expect(byTestId(r, 'daily-today-marker')).toHaveLength(0);
  });

  it('opens a day from the previous part of the window', () => {
    const onOpenDay = jest.fn();
    const r = render(createElement(DailyStrip, { monthOffset: 0, totalsByDate: totals, todayKey, onOpenDay }));
    const slots = r.root.findAll(
      (n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && typeof n.props.testID === 'string' && /^daily-bar-/.test(n.props.testID),
    );
    act(() => {
      slots[9].props.onPress();
    });
    const open = r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && n.props.variant === 'secondary');
    act(() => {
      open[0].props.onPress();
    });
    expect(onOpenDay).toHaveBeenCalledWith(back(20));
  });
});
