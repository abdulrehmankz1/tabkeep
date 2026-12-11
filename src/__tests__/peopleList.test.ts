jest.mock('../store/usePeopleStore', () => ({ usePeopleStore: () => [] }));

import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { buildSections, matchesQuery, parseFilter } from '../components/people/peopleList';
import { computePeopleBalances } from '../lib/peopleBalances';

let seq = 0;
function e(direction: 'gave' | 'received', amount: number, at = 1000): PersonEntry {
  seq += 1;
  return { id: `e${seq}`, direction, amount, date: '2026-12-01', time: '', occurredAt: at };
}
function p(id: string, name: string, entries: PersonEntry[], deletedAt?: number): MockPerson {
  return { id, name, entries, deletedAt } as MockPerson;
}

const people = [
  p('a', 'Areesh', [e('gave', 6700000), e('received', 1000000)]),
  p('b', 'Basit', [e('gave', 50000)]),
  p('c', 'Chand', [e('received', 200000)]),
  p('d', 'Dua', [e('gave', 100, 5), e('received', 100, 6)]),
  p('z', 'Zed', [], 9),
];
const { list, totals } = computePeopleBalances(people);

describe('parseFilter', () => {
  it('accepts the three segments only', () => {
    expect(parseFilter('theyOwe')).toBe('theyOwe');
    expect(parseFilter(['iOwe'])).toBe('iOwe');
    expect(parseFilter('all')).toBe('all');
    expect(parseFilter('settled')).toBeNull();
    expect(parseFilter(undefined)).toBeNull();
  });
});

describe('matchesQuery', () => {
  it('is case-insensitive and ignores surrounding spaces', () => {
    expect(matchesQuery('Areesh', '  ARE ')).toBe(true);
    expect(matchesQuery('Areesh', '')).toBe(true);
    expect(matchesQuery('Areesh', 'bas')).toBe(false);
  });
});

describe('buildSections', () => {
  it('shows they owe, you owe and settled under All, sorted by size, without binned people', () => {
    const sections = buildSections(list, 'all', '');
    expect(sections.map((s) => s.key)).toEqual(['theyOwe', 'iOwe', 'settled']);
    expect(sections[0].rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect(sections[1].rows.map((r) => r.id)).toEqual(['c']);
    expect(sections[2].rows.map((r) => r.id)).toEqual(['d']);
  });

  it('section subtotals equal the balance pair totals', () => {
    const sections = buildSections(list, 'all', '');
    expect(sections[0].subtotal).toBe(totals.receive);
    expect(sections[1].subtotal).toBe(totals.pay);
    expect(sections[0].rows[0].balance).toBe(5700000);
  });

  it('shows a single section for a segment and drops empty sections', () => {
    expect(buildSections(list, 'theyOwe', '').map((s) => s.key)).toEqual(['theyOwe']);
    expect(buildSections(list, 'iOwe', '').map((s) => s.key)).toEqual(['iOwe']);
    expect(buildSections(list, 'iOwe', 'are')).toEqual([]);
  });

  it('filters by search inside every section', () => {
    const sections = buildSections(list, 'all', 'a');
    expect(sections.flatMap((s) => s.rows.map((r) => r.name))).toEqual(['Areesh', 'Basit', 'Chand', 'Dua']);
    expect(buildSections(list, 'all', 'bas').flatMap((s) => s.rows.map((r) => r.id))).toEqual(['b']);
  });
});
