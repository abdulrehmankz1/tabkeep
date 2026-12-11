jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/motion/PopPressable', () => ({ PopPressable: () => null }));
jest.mock('../store/usePeopleStore', () => ({ usePeopleStore: () => undefined }));
jest.mock('../components/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('../components/ui/PersonRow', () => ({ PersonRow: () => null }));
jest.mock('../components/ui/Row', () => ({ Row: () => null }));
jest.mock('../components/ui/Card', () => ({ Card: () => null }));
jest.mock('../components/ui/TextField', () => ({ SearchField: () => null, FIELD_MAX_LENGTH: { name: 40 } }));
jest.mock('../components/ui/AppText', () => ({ AppText: () => null }));

import { canAddFromQuery, matchPeople, normalizeName } from '../components/composer/PersonPickerSheet';
import { chunk, FALLBACK_CATEGORIES, recentCategories } from '../components/composer/recentCategories';
import type { PersonBalance } from '../lib/peopleBalances';

const at = (d: number) => new Date(2026, 0, d).getTime();

describe('recentCategories', () => {
  it('falls back to Food, Transport, Bills, Rent, Other with no history', () => {
    expect(recentCategories([], 'Food')).toEqual([...FALLBACK_CATEGORIES]);
  });

  it('puts the most recently used categories first, newest first, without duplicates', () => {
    const list = recentCategories(
      [
        { category: 'Rent', occurredAt: at(1) },
        { category: 'Chai', occurredAt: at(5) },
        { category: 'Bills', occurredAt: at(3) },
        { category: 'Chai', occurredAt: at(2) },
      ],
      'Chai',
    );
    expect(list).toEqual(['Chai', 'Bills', 'Rent', 'Food', 'Transport']);
  });

  it('ignores binned expenses and unknown (deleted custom) categories', () => {
    const list = recentCategories(
      [
        { category: 'Gone', occurredAt: at(9) },
        { category: 'Rent', occurredAt: at(8), deletedAt: at(9) },
        { category: 'Bills', occurredAt: at(1) },
      ],
      'Bills',
      ['Food', 'Rent', 'Bills', 'Transport', 'Other'],
    );
    expect(list[0]).toBe('Bills');
    expect(list).not.toContain('Gone');
    expect(list.indexOf('Rent')).toBeGreaterThan(list.indexOf('Food'));
  });

  it('puts the current category in the last slot when it is not among the five', () => {
    const list = recentCategories([], 'Groceries');
    expect(list).toHaveLength(5);
    expect(list[4]).toBe('Groceries');
  });

  it('uses the ISO date when occurredAt is missing', () => {
    const list = recentCategories(
      [
        { category: 'Rent', date: '2026-01-01' },
        { category: 'Bills', date: '2026-02-01' },
      ],
      'Food',
    );
    expect(list.slice(0, 2)).toEqual(['Bills', 'Rent']);
  });
});

describe('chunk', () => {
  it('splits tiles into rows', () => {
    expect(chunk([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
  });
});

function person(id: string, name: string, lastActivityAt: number | null): PersonBalance {
  return { id, name, balance: 0, entryCount: 0, lastActivityAt, person: { id, name, entries: [] } };
}

describe('person picker search', () => {
  const list = [person('1', 'Ali Raza', at(1)), person('2', 'Areesh', at(5)), person('3', 'Bilal', null)];

  it('lists newest activity first and filters case-insensitively', () => {
    expect(matchPeople(list, '').map((p) => p.id)).toEqual(['2', '1', '3']);
    expect(matchPeople(list, '  ali ').map((p) => p.id)).toEqual(['1']);
    expect(matchPeople(list, 'zzz')).toEqual([]);
  });

  it('offers "Add as new person" unless the name already exists', () => {
    expect(canAddFromQuery(list, '')).toBe(false);
    expect(canAddFromQuery(list, '   ')).toBe(false);
    expect(canAddFromQuery(list, 'areesh')).toBe(false);
    expect(canAddFromQuery(list, 'Ali')).toBe(true);
    expect(canAddFromQuery(list, 'Kamran')).toBe(true);
    expect(normalizeName('  Ali   Raza ')).toBe('ali raza');
  });
});
