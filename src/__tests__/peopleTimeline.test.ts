import { PersonEntry } from '../data/mockPeople';
import { computeStats, groupEntries, labelForIsoDate, lastActivityLabel } from '../components/people/personStats';
import { isoDateFor } from '../lib/dateGroup';

function entry(id: string, direction: 'gave' | 'received', amount: number, at: Date): PersonEntry {
  return { id, direction, amount, occurredAt: at.getTime(), date: isoDateFor(at), time: '' };
}

describe('labelForIsoDate', () => {
  it('labels today and yesterday', () => {
    expect(labelForIsoDate('2026-12-08', '2026-12-08', 'en')).toBe('Today');
    expect(labelForIsoDate('2026-12-07', '2026-12-08', 'en')).toBe('Yesterday');
  });

  it('refreshes Today after midnight', () => {
    expect(labelForIsoDate('2026-12-08', '2026-12-09', 'en')).toBe('Yesterday');
    expect(labelForIsoDate('2026-12-08', '2026-12-10', 'en')).toBe('8 Dec');
  });

  it('handles month boundaries', () => {
    expect(labelForIsoDate('2026-11-30', '2026-12-01', 'en')).toBe('Yesterday');
    expect(labelForIsoDate('2026-02-27', '2026-03-01', 'en')).toBe('27 Feb');
  });

  it('handles year boundaries', () => {
    expect(labelForIsoDate('2025-12-31', '2026-01-01', 'en')).toBe('Yesterday');
    expect(labelForIsoDate('2025-12-12', '2026-01-05', 'en')).toBe('12 Dec 2025');
    expect(labelForIsoDate('2026-12-12', '2026-12-20', 'en')).toBe('12 Dec');
  });
});

describe('groupEntries', () => {
  const today = '2026-12-08';

  it('keeps same day in different years apart and orders newest first', () => {
    const entries = [
      entry('a', 'gave', 100, new Date(2025, 11, 12, 10, 0)),
      entry('b', 'gave', 200, new Date(2026, 11, 12, 10, 0)),
      entry('c', 'received', 50, new Date(2026, 11, 20, 9, 0)),
    ];
    const groups = groupEntries(entries, '2026-12-20', 'en');
    expect(groups.map((g) => g.label)).toEqual(['Today', '12 Dec', '12 Dec 2025']);
    expect(groups.map((g) => g.items[0].entry.id)).toEqual(['c', 'b', 'a']);
  });

  it('orders same-day entries by time, newest first', () => {
    const entries = [
      entry('early', 'gave', 100, new Date(2026, 11, 8, 8, 0)),
      entry('late', 'gave', 100, new Date(2026, 11, 8, 20, 0)),
      entry('mid', 'gave', 100, new Date(2026, 11, 8, 12, 0)),
    ];
    const [group] = groupEntries(entries, today, 'en');
    expect(group.items.map((i) => i.entry.id)).toEqual(['late', 'mid', 'early']);
  });

  it('computes running balance chronologically regardless of input order', () => {
    const entries = [
      entry('b', 'received', 300, new Date(2026, 11, 7, 9, 0)),
      entry('c', 'gave', 50, new Date(2026, 11, 8, 9, 0)),
      entry('a', 'gave', 1000, new Date(2026, 10, 30, 9, 0)),
    ];
    const items = groupEntries(entries, today, 'en').flatMap((g) => g.items);
    expect(items.map((i) => [i.entry.id, i.runningBalance])).toEqual([
      ['c', 750],
      ['b', 700],
      ['a', 1000],
    ]);
  });

  it('is stable for identical timestamps', () => {
    const at = new Date(2026, 11, 8, 9, 0);
    const entries = [entry('x', 'gave', 10, at), entry('y', 'gave', 20, at)];
    const items = groupEntries(entries, today, 'en')[0].items;
    expect(items.map((i) => i.entry.id)).toEqual(['x', 'y']);
    expect(items[0].runningBalance).toBe(30);
  });
});

describe('lastActivity', () => {
  it('uses the latest occurredAt rather than array position', () => {
    const entries = [
      entry('old', 'gave', 1, new Date(2025, 0, 2, 9, 0)),
      entry('new', 'gave', 1, new Date(2026, 11, 7, 9, 0)),
    ];
    expect(lastActivityLabel(entries, '2026-12-08', 'en')).toBe('Yesterday');
    expect(computeStats(entries, '2026-12-10', 'en').lastActivity).toBe('7 Dec');
    expect(lastActivityLabel([], '2026-12-08')).toBeNull();
  });
});
