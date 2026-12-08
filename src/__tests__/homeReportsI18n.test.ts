import en from '../i18n/locales/en/home';
import enReports from '../i18n/locales/en/reports';
import ur from '../i18n/locales/ur/home';
import urReports from '../i18n/locales/ur/reports';
import { monthName, monthYearLabel } from '../lib/monthFilter';
import { spendTrend } from '../lib/trend';
import { labelForIso } from '../components/reports/format';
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
    expect(monthName(0, 'ur')).toBe('Disambar');
    expect(monthName(3, 'ur')).toBe('Sitambar');
    expect(monthYearLabel(1, 'en')).toBe('November 2026');
    expect(monthYearLabel(1, 'ur')).toBe('Navambar 2026');
  });

  it('labels dates from another year in both languages', () => {
    expect(labelForIso('2026-12-08', 'en')).toBe('Today');
    expect(labelForIso('2026-12-08', 'ur')).toBe('Aaj');
    expect(labelForIso('2025-03-04', 'en')).toBe('4 Mar 2025');
    expect(labelForIso('2025-03-04', 'ur')).toBe('4 Mar 2025');
  });

  it('renders the home subtitle with the month', () => {
    expect(translate('en', 'home.spentIn', { month: 'December' })).toBe('spent in December');
    expect(translate('ur', 'home.spentIn', { month: 'Disambar' })).toBe('Disambar mein kharch');
  });
});

describe('trend wording', () => {
  it('words increases, decreases and no change per language', () => {
    expect(spendTrend(150, 100, 'May', 'en')).toEqual({ text: '↑ 50% more than May', good: false });
    expect(spendTrend(150, 100, 'Disambar', 'ur')).toEqual({ text: '↑ Disambar se 50% zyada', good: false });
    expect(spendTrend(75, 100, 'May', 'en')).toEqual({ text: '↓ 25% less than May', good: true });
    expect(spendTrend(75, 100, 'May', 'ur')).toEqual({ text: '↓ May se 25% kam', good: true });
    expect(spendTrend(100, 100, 'May', 'en')?.text).toBe('About the same as May');
    expect(spendTrend(100, 100, 'May', 'ur')?.text).toBe('May ke qareeb qareeb barabar');
  });
});
