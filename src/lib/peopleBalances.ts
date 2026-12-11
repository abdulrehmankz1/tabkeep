import { useMemo } from 'react';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { usePeopleStore } from '../store/usePeopleStore';
import { calculateBalance } from './balance';

export interface PersonBalance {
  id: string;
  name: string;
  phone?: string;
  balance: number;
  entryCount: number;
  lastActivityAt: number | null;
  person: MockPerson;
}

export interface PeopleTotals {
  receive: number;
  pay: number;
  receiveCount: number;
  payCount: number;
  settledCount: number;
  given: number;
  received: number;
  outstanding: number;
}

export interface PeopleBalances {
  list: PersonBalance[];
  byId: Record<string, PersonBalance>;
  totals: PeopleTotals;
}

function latestOccurredAt(entries: PersonEntry[]): number | null {
  let latest: number | null = null;
  for (const e of entries) if (latest === null || e.occurredAt > latest) latest = e.occurredAt;
  return latest;
}

export function toPersonBalance(person: MockPerson): PersonBalance {
  return {
    id: person.id,
    name: person.name,
    phone: person.phone,
    balance: calculateBalance(person.entries),
    entryCount: person.entries.length,
    lastActivityAt: latestOccurredAt(person.entries),
    person,
  };
}

export function computePeopleBalances(people: MockPerson[]): PeopleBalances {
  const list: PersonBalance[] = [];
  const byId: Record<string, PersonBalance> = {};
  const totals: PeopleTotals = {
    receive: 0,
    pay: 0,
    receiveCount: 0,
    payCount: 0,
    settledCount: 0,
    given: 0,
    received: 0,
    outstanding: 0,
  };
  for (const person of people) {
    if (person.deletedAt) continue;
    const row = toPersonBalance(person);
    list.push(row);
    byId[row.id] = row;
    if (row.balance > 0) {
      totals.receive += row.balance;
      totals.receiveCount += 1;
    } else if (row.balance < 0) {
      totals.pay += -row.balance;
      totals.payCount += 1;
    } else {
      totals.settledCount += 1;
    }
    for (const e of person.entries) {
      if (e.direction === 'gave') totals.given += e.amount;
      else totals.received += e.amount;
    }
  }
  totals.outstanding = totals.receive - totals.pay;
  return { list, byId, totals };
}

export type BalanceFilter = 'all' | 'theyOwe' | 'iOwe' | 'settled';

export function filterBalances(list: PersonBalance[], filter: BalanceFilter): PersonBalance[] {
  switch (filter) {
    case 'theyOwe':
      return list.filter((p) => p.balance > 0);
    case 'iOwe':
      return list.filter((p) => p.balance < 0);
    case 'settled':
      return list.filter((p) => p.balance === 0);
    default:
      return list;
  }
}

export function sortByBalanceDesc(list: PersonBalance[]): PersonBalance[] {
  return [...list].sort(
    (a, b) => Math.abs(b.balance) - Math.abs(a.balance) || a.name.localeCompare(b.name),
  );
}

export function sortByRecentActivity(list: PersonBalance[]): PersonBalance[] {
  return [...list].sort(
    (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0) || a.name.localeCompare(b.name),
  );
}

export function entryTotalsBetween(
  list: PersonBalance[],
  start: number,
  end: number,
): { given: number; received: number } {
  let given = 0;
  let received = 0;
  for (const row of list) {
    for (const e of row.person.entries) {
      if (e.occurredAt < start || e.occurredAt >= end) continue;
      if (e.direction === 'gave') given += e.amount;
      else received += e.amount;
    }
  }
  return { given, received };
}

export function usePeopleBalances(): PeopleBalances {
  const people = usePeopleStore((s) => s.people);
  return useMemo(() => computePeopleBalances(people), [people]);
}

export function usePersonBalance(id: string | undefined): PersonBalance | undefined {
  const { byId } = usePeopleBalances();
  return id ? byId[id] : undefined;
}
