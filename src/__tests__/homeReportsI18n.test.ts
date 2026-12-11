import en from '../i18n/locales/en/home';
import enReports from '../i18n/locales/en/reports';
import ur from '../i18n/locales/ur/home';
import urReports from '../i18n/locales/ur/reports';
import { monthName, monthYearLabel } from '../lib/monthFilter';
import { spendTrend } from '../lib/trend';
import { labelForIso } from '../components/reports/format';
import { barHeight, buildMonthDays, EMPTY_BAR, peakDay, STRIP_HEIGHT } from '../components/reports/strip';
import { dayHeading, groupRecentByDay, spendSummary } from '../components/home/recent';
import type { MockExpense } from '../data/mockExpenses';
import { translate } from '../i18n';

const pairs: [string, Record<string, string>, Record<string, string>][] = [
  ['home', en, ur],
  ['reports', enReports, urReports],
];

function placeholders(value: string): string[] {
  return (value.match(/\{\w+\}/g) ?? []).sort();
}

describe.each(pairs)('%s locale parity', (_name, a, b) => {
  it('has identical keys', () => {
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
  });

  it('has no empty values', () => {
    for (const dict of [a, b]) {
      for (const [key, value] of Object.entries(dict)) {
        expect([key, value.trim().length > 0]).toEqual([key, true]);
      }
    }
  });

  it('keeps the same placeholders', () => {
    for (const key of Object.keys(a)) {
      expect([key, placeholders(b[key])]).toEqual([key, placeholders(a[key])]);
    }
  });
});

describe('month labels', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-08T12:00:00'));
  });
  afterEach(() => jest.useRealTimers());

  it('renders English and Roman Urdu month names', () => {
    expect(monthName(0, 'en')).toBe('December');
    expect(monthName(0, 'ur')).toBe('December');
    expect(monthName(3, 'ur')).toBe('September');
    expect(monthYearLabel(1, 'en')).toBe('November 2026');
    expect(monthYearLabel(1, 'ur')).toBe('November 2026');
  });

  it('labels dates from another year in both languages', () => {
    expect(labelForIso('2026-12-08', 'en')).toBe('Today');
    expect(labelForIso('2026-12-08', 'ur')).toBe('Today');
    expect(labelForIso('2025-03-04', 'en')).toBe('4 Mar 2025');
    expect(labelForIso('2025-03-04', 'ur')).toBe('4 Mar 2025');
  });

  it('renders the spend hero labels with the month', () => {
    expect(translate('en', 'home.spentInMonth', { month: 'December' })).toBe('Spent in December');
    expect(translate('ur', 'home.spentInMonth', { month: 'December' })).toBe('December mein kharcha');
    expect(translate('en', 'reports.spentIn', { month: 'December' })).toBe('Spent in December');
    expect(translate('ur', 'reports.spentIn', { month: 'December' })).toBe('December mein kharcha');
  });

  it('heads recent days with relative words, weekday and year when needed', () => {
    const now = new Date('2026-12-08T12:00:00');
    expect(dayHeading('2026-12-08', 'en', now)).toBe('Today');
    expect(dayHeading('2026-12-07', 'ur', now)).toBe(translate('ur', 'dates.yesterday'));
    expect(dayHeading('2026-12-02', 'en', now)).toBe(`${translate('en', 'dates.weekdayShort.3')} 2 ${translate('en', 'dates.month.12')}`);
    expect(dayHeading('2025-03-04', 'en', now)).toContain('2025');
  });
});

describe('trend wording', () => {
  it('words increases, decreases and no change per language', () => {
    expect(spendTrend(150, 100, 'May', 'en')).toEqual({ text: '↑ 50% more than May', good: false });
    expect(spendTrend(150, 100, 'December', 'ur')).toEqual({ text: '↑ December se 50% zyada', good: false });
    expect(spendTrend(75, 100, 'May', 'en')).toEqual({ text: '↓ 25% less than May', good: true });
    expect(spendTrend(75, 100, 'May', 'ur')).toEqual({ text: '↓ May se 25% kam', good: true });
    expect(spendTrend(100, 100, 'May', 'en')?.text).toBe('About the same as May');
    expect(spendTrend(100, 100, 'May', 'ur')?.text).toBe('May ke lagbhag barabar');
  });
});

function expense(id: string, date: string, amount: number, extra: Partial<MockExpense> = {}): MockExpense {
  return { id, note: id, time: '10:00 AM', dateGroup: '', date, amount, color: '', icon: 'tag', category: 'Food', ...extra };
}

describe('home spend and recent groups', () => {
  const list = [
    expense('a', '2026-12-08', 500, { occurredAt: 2 }),
    expense('b', '2026-12-08', 250, { occurredAt: 3 }),
    expense('c', '2026-12-07', 1000),
    expense('d', '2026-12-05', 100),
    expense('e', '2026-12-04', 100),
    expense('f', '2026-12-03', 100),
    expense('g', '2026-11-30', 9000),
    expense('x', '2026-12-08', 7000, { deletedAt: 1 }),
  ];

  it('sums the month and today without deleted entries', () => {
    const inDec = (d: string) => d.startsWith('2026-12');
    expect(spendSummary(list, '2026-12-08', inDec)).toEqual({ month: 2050, today: 750, count: 6 });
  });

  it('keeps the newest 5 expenses grouped by day with full day totals', () => {
    const days = groupRecentByDay(list, 5);
    expect(days.map((d) => d.date)).toEqual(['2026-12-08', '2026-12-07', '2026-12-05', '2026-12-04']);
    expect(days[0].items.map((e) => e.id)).toEqual(['b', 'a']);
    expect(days[0].total).toBe(750);
    expect(days.reduce((n, d) => n + d.items.length, 0)).toBe(5);
  });

  it('returns no groups when there are no expenses', () => {
    expect(groupRecentByDay([], 5)).toEqual([]);
  });
});

describe('reports daily strip', () => {
  const now = new Date('2026-12-08T12:00:00');

  it('builds one bar per day of the selected month', () => {
    expect(buildMonthDays(0, new Map(), now)).toHaveLength(31);
    expect(buildMonthDays(10, new Map(), now)).toHaveLength(28);
    const days = buildMonthDays(0, new Map([['2026-12-02', 400]]), now);
    expect(days[1]).toEqual({ day: 2, date: '2026-12-02', total: 400 });
  });

  it('finds the peak day and scales bars to the strip height', () => {
    const days = buildMonthDays(0, new Map([['2026-12-02', 400], ['2026-12-05', 1600]]), now);
    const peak = peakDay(days);
    expect(peak?.date).toBe('2026-12-05');
    expect(barHeight(1600, 1600)).toBe(STRIP_HEIGHT);
    expect(barHeight(400, 1600)).toBe(STRIP_HEIGHT / 4);
    expect(barHeight(1, 1600)).toBeGreaterThan(EMPTY_BAR);
    expect(barHeight(0, 1600)).toBe(EMPTY_BAR);
    expect(barHeight(1600, 1600, 120)).toBe(120);
    expect(barHeight(0, 1600, 120)).toBe(EMPTY_BAR);
    expect(peakDay(buildMonthDays(0, new Map(), now))).toBeNull();
  });

  it('keeps udhaar out of Home and Reports copy', () => {
    for (const [, a, b] of pairs) {
      for (const value of [...Object.values(a), ...Object.values(b)]) {
        expect(value.toLowerCase()).not.toContain('udhaar');
      }
    }
  });
});
