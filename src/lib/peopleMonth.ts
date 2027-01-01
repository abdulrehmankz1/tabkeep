import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { calculateBalance, type Direction } from './balance';

export interface PersonMonth {
  opening: number;
  given: number;
  received: number;
  closing: number;
  entries: PersonEntry[];
}

export interface PersonMonthRow extends Omit<PersonMonth, 'entries'> {
  id: string;
  name: string;
}

export interface PeopleMonth {
  given: number;
  received: number;
  rows: PersonMonthRow[];
}

function entryMonth(entry: PersonEntry): string {
  return entry.date.slice(0, 7);
}

function totalFor(entries: readonly PersonEntry[], direction: Direction): number {
  return entries.reduce((sum, e) => (e.direction === direction ? sum + e.amount : sum), 0);
}

export function personMonth(entries: readonly PersonEntry[], month: string): PersonMonth {
  const opening = calculateBalance(entries.filter((e) => entryMonth(e) < month));
  const inMonth = entries
    .filter((e) => entryMonth(e) === month)
    .sort((a, b) => b.occurredAt - a.occurredAt);
  return {
    opening,
    given: totalFor(inMonth, 'gave'),
    received: totalFor(inMonth, 'received'),
    closing: opening + calculateBalance(inMonth),
    entries: inMonth,
  };
}

export function peopleMonth(people: readonly MockPerson[], month: string): PeopleMonth {
  const result: PeopleMonth = { given: 0, received: 0, rows: [] };
  for (const person of people) {
    if (person.deletedAt) continue;
    const { entries, ...summary } = personMonth(person.entries, month);
    if (entries.length === 0 && summary.closing === 0) continue;
    result.given += summary.given;
    result.received += summary.received;
    result.rows.push({ id: person.id, name: person.name, ...summary });
  }
  result.rows.sort(
    (a, b) => Math.abs(b.closing) - Math.abs(a.closing) || a.name.localeCompare(b.name),
  );
  return result;
}
