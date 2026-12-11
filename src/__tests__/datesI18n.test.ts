import { labelForIsoDate, lastActivityLabel } from '../components/people/personStats';
import { dateGroupFor, formatDisplayDate } from '../lib/dateGroup';
import { useSettingsStore } from '../store/useSettingsStore';

describe('date labels per language', () => {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);

  it('labels today and yesterday', () => {
    expect(dateGroupFor(today, 'en')).toBe('Today');
    expect(dateGroupFor(today, 'ur')).toBe('Today');
    expect(dateGroupFor(yesterday, 'en')).toBe('Yesterday');
    expect(dateGroupFor(yesterday, 'ur')).toBe('Yesterday');
    expect(formatDisplayDate(today, 'ur')).toBe('Today');
    expect(formatDisplayDate(today, 'en')).toBe('Today');
  });

  it('formats older dates with short month names', () => {
    const old = new Date(2025, 2, 5);
    expect(dateGroupFor(old, 'en')).toBe('5 Mar');
    expect(dateGroupFor(old, 'ur')).toBe('5 Mar');
    expect(formatDisplayDate(old, 'en')).toBe('5 Mar 2025');
    expect(formatDisplayDate(old, 'ur')).toBe('5 Mar 2025');
  });

  it('labels iso dates in both languages', () => {
    expect(labelForIsoDate('2026-12-08', '2026-12-08', 'ur')).toBe('Today');
    expect(labelForIsoDate('2026-12-07', '2026-12-08', 'ur')).toBe('Yesterday');
    expect(labelForIsoDate('2026-11-30', '2026-12-08', 'ur')).toBe('30 Nov');
    expect(labelForIsoDate('2025-11-30', '2026-12-08', 'en')).toBe('30 Nov 2025');
  });

  it('uses the stored language when none is given', () => {
    useSettingsStore.getState().setLanguage('ur');
    expect(labelForIsoDate('2026-12-08', '2026-12-08')).toBe('Today');
    useSettingsStore.getState().setLanguage('en');
    expect(labelForIsoDate('2026-12-08', '2026-12-08')).toBe('Today');
  });

  it('builds last activity label per language', () => {
    const entries = [
      { id: '1', amount: 100, direction: 'gave' as const, note: '', time: '1:00 PM', date: '2026-12-07', occurredAt: 1 },
    ];
    expect(lastActivityLabel(entries, '2026-12-08', 'ur')).toBe('Yesterday');
    expect(lastActivityLabel(entries, '2026-12-08', 'en')).toBe('Yesterday');
  });
});
