jest.mock('../store/usePeopleStore', () => {
  const { create } = require('zustand');
  return { usePeopleStore: create(() => ({ people: [] })) };
});

import type { MockPerson, PersonEntry } from '../data/mockPeople';
import {
  computePeopleBalances,
  entryTotalsBetween,
  filterBalances,
  sortByBalanceDesc,
  sortByRecentActivity,
} from '../lib/peopleBalances';

let seq = 0;
function entry(amount: number, direction: 'gave' | 'received', occurredAt: number): PersonEntry {
  seq += 1;
  return { id: `e${seq}`, amount, direction, date: '2026-12-01', time: '10:00 AM', occurredAt };
}

const areesh: MockPerson = {
  id: 'a',
  name: 'Areesh',
  entries: [entry(6_700_000, 'gave', 3), entry(1_000_000, 'received', 5)],
};
const bilal: MockPerson = { id: 'b', name: 'Bilal', entries: [entry(200_000, 'received', 10)] };
const sana: MockPerson = {
  id: 's',
  name: 'Sana',
  entries: [entry(50_000, 'gave', 1), entry(50_000, 'received', 2)],
};
const empty: MockPerson = { id: 'e', name: 'Empty', entries: [] };
const binned: MockPerson = {
  id: 'x',
  name: 'Binned',
  entries: [entry(999_999, 'gave', 4)],
  deletedAt: 123,
};

describe('computePeopleBalances', () => {
  const result = computePeopleBalances([areesh, bilal, sana, empty, binned]);

  it('uses integer paisas: gave adds, received subtracts; positive means they owe you', () => {
    expect(result.byId.a.balance).toBe(5_700_000);
    expect(result.byId.b.balance).toBe(-200_000);
    expect(result.byId.s.balance).toBe(0);
    expect(result.byId.e.balance).toBe(0);
    expect(Number.isInteger(result.byId.a.balance)).toBe(true);
  });

  it('skips people in the bin', () => {
    expect(result.byId.x).toBeUndefined();
    expect(result.list.map((p) => p.id)).toEqual(['a', 'b', 's', 'e']);
  });

  it('totals match the per-person numbers', () => {
    expect(result.totals).toEqual({
      receive: 5_700_000,
      pay: 200_000,
      receiveCount: 1,
      payCount: 1,
      settledCount: 2,
      given: 6_750_000,
      received: 1_250_000,
      outstanding: 5_500_000,
    });
    expect(result.totals.given - result.totals.received).toBe(result.totals.outstanding);
  });

  it('tracks entry count and last activity', () => {
    expect(result.byId.a.entryCount).toBe(2);
    expect(result.byId.a.lastActivityAt).toBe(5);
    expect(result.byId.e.lastActivityAt).toBeNull();
  });

  it('returns the same number for a person however it is looked up', () => {
    const fromList = result.list.find((p) => p.id === 'a')!.balance;
    const fromFilter = filterBalances(result.list, 'theyOwe').find((p) => p.id === 'a')!.balance;
    expect(fromList).toBe(result.byId.a.balance);
    expect(fromFilter).toBe(result.byId.a.balance);
  });
});

describe('filters and sorting', () => {
  const { list } = computePeopleBalances([areesh, bilal, sana, empty]);

  it('filters by direction', () => {
    expect(filterBalances(list, 'theyOwe').map((p) => p.id)).toEqual(['a']);
    expect(filterBalances(list, 'iOwe').map((p) => p.id)).toEqual(['b']);
    expect(filterBalances(list, 'settled').map((p) => p.id)).toEqual(['s', 'e']);
    expect(filterBalances(list, 'all')).toHaveLength(4);
  });

  it('sorts by absolute balance, then name', () => {
    expect(sortByBalanceDesc(list).map((p) => p.id)).toEqual(['a', 'b', 'e', 's']);
  });

  it('sorts by newest activity with no-activity people last', () => {
    expect(sortByRecentActivity(list).map((p) => p.id)).toEqual(['b', 'a', 's', 'e']);
  });

  it('sums entries inside a time range', () => {
    expect(entryTotalsBetween(list, 2, 6)).toEqual({ given: 6_700_000, received: 1_050_000 });
  });
});
