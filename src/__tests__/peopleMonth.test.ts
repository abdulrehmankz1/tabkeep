import { groupEntriesByMonth } from '../components/people/personStats';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { calculateBalance } from '../lib/balance';
import { isoDateFor } from '../lib/dateGroup';
import { monthKeyForOffset } from '../lib/incomeForm';
import { peopleMonth, personMonth } from '../lib/peopleMonth';

let seq = 0;
function entry(amount: number, direction: 'gave' | 'received', at: Date): PersonEntry {
  seq += 1;
  return {
    id: `e${seq}`,
    amount,
    direction,
    date: isoDateFor(at),
    time: '10:00 AM',
    occurredAt: at.getTime(),
  };
}

function person(id: string, name: string, entries: PersonEntry[], deletedAt?: number): MockPerson {
  return { id, name, entries, deletedAt };
}

const nov = entry(500_000, 'gave', new Date(2026, 10, 12, 10));
const decEarly = entry(200_000, 'received', new Date(2026, 11, 3, 10));
const decLate = entry(100_050, 'gave', new Date(2026, 11, 20, 10));
const jan = entry(50_000, 'received', new Date(2027, 0, 1, 10));
const all = [jan, decEarly, nov, decLate];

describe('personMonth', () => {
  it('splits the ledger into opening, given, received and closing', () => {
    expect(personMonth(all, '2026-12')).toEqual({
      opening: 500_000,
      given: 100_050,
      received: 200_000,
      closing: 400_050,
      entries: [decLate, decEarly],
    });
  });

  it('carries the closing balance into the next month across a year boundary', () => {
    const december = personMonth(all, '2026-12');
    const january = personMonth(all, '2027-01');
    expect(january.opening).toBe(december.closing);
    expect(january.closing).toBe(350_050);
  });

  it('closes a past month without later entries', () => {
    expect(personMonth(all, '2026-11')).toMatchObject({ opening: 0, closing: 500_000 });
    expect(calculateBalance(all)).toBe(350_050);
  });

  it('opens and closes on the same balance when the month has no entries', () => {
    expect(personMonth(all, '2027-02')).toEqual({
      opening: 350_050,
      given: 0,
      received: 0,
      closing: 350_050,
      entries: [],
    });
  });

  it('is all zero before the first entry and for an empty ledger', () => {
    const zero = { opening: 0, given: 0, received: 0, closing: 0, entries: [] };
    expect(personMonth(all, '2026-10')).toEqual(zero);
    expect(personMonth([], '2026-12')).toEqual(zero);
  });

  it('is negative when the user owes them', () => {
    const entries = [
      entry(300_000, 'received', new Date(2026, 10, 5)),
      entry(100_000, 'gave', new Date(2026, 11, 5)),
    ];
    expect(personMonth(entries, '2026-12')).toMatchObject({ opening: -300_000, closing: -200_000 });
  });

  it('keeps the first and last minute of a month inside it', () => {
    const first = entry(1, 'gave', new Date(2026, 11, 1, 0, 0));
    const last = entry(2, 'gave', new Date(2026, 11, 31, 23, 59));
    expect(personMonth([first, last], '2026-12').entries).toEqual([last, first]);
    expect(personMonth([first, last], '2026-11').closing).toBe(0);
    expect(personMonth([first, last], '2027-01').opening).toBe(3);
  });

  it('uses the entry date rather than occurredAt for month membership', () => {
    const shifted = { ...entry(700, 'gave', new Date(2027, 0, 1, 1)), date: '2026-12-31' };
    expect(personMonth([shifted], '2026-12').given).toBe(700);
    expect(personMonth([shifted], '2027-01')).toMatchObject({ opening: 700, given: 0 });
  });

  it('keeps the given order for entries at the same moment and does not mutate the input', () => {
    const at = new Date(2026, 11, 8, 9);
    const input = Object.freeze([entry(1, 'gave', at), entry(2, 'gave', at), decLate]);
    expect(personMonth(input, '2026-12').entries).toEqual([decLate, input[0], input[1]]);
  });

  it('matches the timeline order and running balance at both ends of the month', () => {
    const group = groupEntriesByMonth(all, 'en').find((g) => g.key === '2026-12');
    const december = personMonth(all, '2026-12');
    expect(group?.items.map((i) => i.entry)).toEqual(december.entries);
    expect(group?.items[0].runningBalance).toBe(december.closing);
  });
});

describe('personMonth for the current month', () => {
  const now = new Date(2026, 11, 15, 12);
  const month = monthKeyForOffset(0, now);
  const past = [nov, decEarly];

  it('closes on the present balance when nothing is dated in a later month', () => {
    expect(personMonth(past, month).closing).toBe(calculateBalance(past));
  });

  it('counts an entry dated later in the same month, as the present balance does', () => {
    const entries = [...past, decLate];
    expect(decLate.occurredAt).toBeGreaterThan(now.getTime());
    expect(personMonth(entries, month).closing).toBe(calculateBalance(entries));
  });

  it('leaves an entry dated in a later month out of closing, unlike the present balance', () => {
    const entries = [...past, jan];
    expect(personMonth(entries, month).closing).toBe(300_000);
    expect(calculateBalance(entries)).toBe(250_000);
  });
});

describe('peopleMonth', () => {
  const areesh = person('a', 'Areesh', all);
  const bilal = person('b', 'Bilal', [entry(900_000, 'received', new Date(2026, 9, 1))]);
  const settledNow = person('s', 'Sana', [
    entry(60_000, 'gave', new Date(2026, 10, 1)),
    entry(60_000, 'received', new Date(2026, 11, 1)),
  ]);
  const settledBefore = person('t', 'Tariq', [
    entry(70_000, 'gave', new Date(2026, 9, 1)),
    entry(70_000, 'received', new Date(2026, 10, 1)),
  ]);
  const futureOnly = person('f', 'Farah', [entry(80_000, 'gave', new Date(2027, 0, 5))]);
  const empty = person('e', 'Empty', []);
  const binned = person('x', 'Binned', [entry(999_999, 'gave', new Date(2026, 11, 4))], 123);
  const people = [settledNow, areesh, settledBefore, futureOnly, empty, binned, bilal];

  it('totals the month over live people', () => {
    expect(peopleMonth(people, '2026-12')).toMatchObject({ given: 100_050, received: 260_000 });
  });

  it('lists people with activity or a non-zero closing balance, largest balance first', () => {
    expect(peopleMonth(people, '2026-12').rows).toEqual([
      { id: 'b', name: 'Bilal', opening: -900_000, given: 0, received: 0, closing: -900_000 },
      {
        id: 'a',
        name: 'Areesh',
        opening: 500_000,
        given: 100_050,
        received: 200_000,
        closing: 400_050,
      },
      { id: 's', name: 'Sana', opening: 60_000, given: 0, received: 60_000, closing: 0 },
    ]);
  });

  it('orders equal balances by name', () => {
    const at = new Date(2026, 11, 2);
    const rows = peopleMonth(
      [person('2', 'Zara', [entry(5, 'received', at)]), person('1', 'Ali', [entry(5, 'gave', at)])],
      '2026-12',
    ).rows;
    expect(rows.map((r) => r.name)).toEqual(['Ali', 'Zara']);
  });

  it('is empty without people or before any activity', () => {
    const none = { given: 0, received: 0, rows: [] };
    expect(peopleMonth([], '2026-12')).toEqual(none);
    expect(peopleMonth(people, '2026-01')).toEqual(none);
  });
});
