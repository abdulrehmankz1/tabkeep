import { calculateBalance, isSettled } from '../lib/balance';
import { rawToPaisas } from '../lib/amountInput';

const gave = (amount: number) => ({ amount, direction: 'gave' as const });
const got = (amount: number) => ({ amount, direction: 'received' as const });

function reportTotals(people: { entries: { amount: number; direction: 'gave' | 'received' }[] }[]) {
  const given = people.reduce((s, p) => s + p.entries.filter((e) => e.direction === 'gave').reduce((a, e) => a + e.amount, 0), 0);
  const received = people.reduce((s, p) => s + p.entries.filter((e) => e.direction === 'received').reduce((a, e) => a + e.amount, 0), 0);
  return { given, received, outstanding: given - received };
}

describe('udhaar balance audit', () => {
  it('positive means they owe the user, negative means the user owes them', () => {
    expect(calculateBalance([gave(100000)])).toBe(100000);
    expect(calculateBalance([got(100000)])).toBe(-100000);
  });

  it('partial settlements reduce the balance and a full one reaches exactly zero', () => {
    const entries = [gave(1000000), got(250000), got(250000), got(500000)];
    expect(calculateBalance(entries.slice(0, 2))).toBe(750000);
    expect(calculateBalance(entries.slice(0, 3))).toBe(500000);
    expect(isSettled(calculateBalance(entries))).toBe(true);
  });

  it('over-settlement flips the sign instead of clamping', () => {
    expect(calculateBalance([gave(1000), got(1500)])).toBe(-500);
  });

  it('is independent of entry order', () => {
    const entries = [gave(1999), got(1), gave(5), got(2003), gave(77)];
    expect(calculateBalance([...entries].reverse())).toBe(calculateBalance(entries));
  });

  it('typed amounts convert to exact integer paisas with no drift across many entries', () => {
    const raws = ['0.10', '0.20', '0.29', '1.15', '19.99', '4.35', '0.07'];
    const paisas = raws.map(rawToPaisas);
    expect(paisas).toEqual([10, 20, 29, 115, 1999, 435, 7]);
    expect(paisas.every(Number.isInteger)).toBe(true);
    const balance = calculateBalance([...paisas.map(gave), ...paisas.map(got)]);
    expect(balance).toBe(0);
  });

  it('repeated 10 paisa entries sum exactly', () => {
    const entries = Array.from({ length: 1000 }, () => gave(10));
    expect(calculateBalance(entries)).toBe(10000);
  });

  it('handles the maximum keypad amount without losing precision', () => {
    const max = rawToPaisas('9999999999.99');
    expect(max).toBe(999999999999);
    expect(calculateBalance([gave(max), got(max)])).toBe(0);
  });

  it('report totals equal the sum of per person balances', () => {
    const people = [
      { entries: [gave(5000), got(2000)] },
      { entries: [got(7000)] },
      { entries: [] },
      { entries: [gave(1), got(1)] },
    ];
    const perPerson = people.reduce((s, p) => s + calculateBalance(p.entries), 0);
    const totals = reportTotals(people);
    expect(totals.outstanding).toBe(perPerson);
    expect(totals.given).toBe(5001);
    expect(totals.received).toBe(9001);
    expect(totals.outstanding).toBe(-4000);
  });
});
