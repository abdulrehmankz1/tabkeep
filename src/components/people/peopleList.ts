import {
  filterBalances,
  PersonBalance,
  sortByBalanceDesc,
  sortByRecentActivity,
} from '../../lib/peopleBalances';

export type PeopleFilter = 'all' | 'theyOwe' | 'iOwe';
export type SectionKey = 'theyOwe' | 'iOwe' | 'settled';

export interface Section {
  key: SectionKey;
  rows: PersonBalance[];
  subtotal: number;
}

export function parseFilter(value: string | string[] | undefined): PeopleFilter | null {
  const v = Array.isArray(value) ? value[0] : value;
  return v === 'all' || v === 'theyOwe' || v === 'iOwe' ? v : null;
}

export function matchesQuery(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || name.toLowerCase().includes(q);
}

export function buildSections(list: PersonBalance[], filter: PeopleFilter, query: string): Section[] {
  const visible = list.filter((p) => matchesQuery(p.name, query));
  const make = (key: SectionKey, rows: PersonBalance[]): Section => ({
    key,
    rows,
    subtotal: rows.reduce((s, p) => s + Math.abs(p.balance), 0),
  });
  const owed = make('theyOwe', sortByBalanceDesc(filterBalances(visible, 'theyOwe')));
  const owing = make('iOwe', sortByBalanceDesc(filterBalances(visible, 'iOwe')));
  const settled = make('settled', sortByRecentActivity(filterBalances(visible, 'settled')));
  const all = filter === 'all' ? [owed, owing, settled] : filter === 'theyOwe' ? [owed] : [owing];
  return all.filter((s) => s.rows.length > 0);
}
