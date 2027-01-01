import { payerLedgerFields, payerPersonId, personPayerRef } from '../lib/expensePayer';
import { initialExpensePersonId, lastUsedAccountId } from '../lib/incomeForm';
import type { AccountItem, ExpenseLink } from '../lib/accountBalance';
import {
  type BackupExpenseRecord,
  type BackupPersonRecord,
  packPayers,
  payerLinksForRestore,
  peopleForRestore,
} from '../lib/backupPayers';

const ISO = '2026-06-01T10:00:00.000Z';
const LATER = '2026-06-02T10:00:00.000Z';
const expense = (over: Partial<BackupExpenseRecord> = {}): BackupExpenseRecord => ({
  amount: -500,
  category: 'Food',
  note: 'lunch',
  occurredAt: ISO,
  source: 'manual',
  createdAt: ISO,
  ...over,
});
const entry = (expenseIndex?: number) => ({
  amount: 500,
  direction: 'received' as const,
  note: 'lunch',
  occurredAt: ISO,
  createdAt: LATER,
  ...(expenseIndex === undefined ? {} : { expenseIndex }),
});
const person = (name: string, entries: BackupPersonRecord['entries'] = []): BackupPersonRecord => ({
  name,
  createdAt: ISO,
  entries,
});

describe('payer refs', () => {
  it('round-trips a person and ignores accounts', () => {
    expect(payerPersonId(personPayerRef('p1'))).toBe('p1');
    for (const ref of [undefined, '', 'primary', 'person:', 'xperson:p1'])
      expect(payerPersonId(ref)).toBeUndefined();
  });

  it('builds a positive received entry', () => {
    const occurredAt = new Date(ISO);
    expect(payerLedgerFields({ amount: -500, note: 'x', occurredAt })).toEqual({
      amount: 500,
      direction: 'received',
      note: 'x',
      occurredAt,
    });
  });
});

describe('expense form helpers', () => {
  const links = new Map<string, ExpenseLink>([
    ['e1', { expenseId: 'e1', accountId: 'person:p1', createdAt: 99 }],
    ['e2', { expenseId: 'e2', accountId: 'primary', createdAt: 1 }],
  ]);

  it('finds the initial person only for an expense a person paid', () => {
    expect(initialExpensePersonId('e1', links)).toBe('p1');
    expect(initialExpensePersonId('e2', links)).toBeUndefined();
    expect(initialExpensePersonId('unlinked', links)).toBeUndefined();
    expect(initialExpensePersonId(undefined, links)).toBeUndefined();
  });

  it('never returns a person as the last used account', () => {
    const accounts = [{ id: 'primary', isDefault: true, archived: false }] as AccountItem[];
    expect(lastUsedAccountId(accounts, [], links.values())).toBe('primary');
  });
});

describe('backup payers', () => {
  it('packs payers as indexes without expense ids or person refs', () => {
    const packed = packPayers(
      [
        { id: 'e0', ...expense() },
        { id: 'e1', ...expense() },
        { id: 'e2', ...expense() },
      ],
      [
        { id: 'p0', name: 'A', createdAt: ISO, entries: [] },
        {
          id: 'p1',
          name: 'B',
          createdAt: ISO,
          entries: [
            { id: 'e1', ...entry() },
            { id: 'own', ...entry() },
          ],
        },
      ],
      [
        { expenseId: 'e0', accountId: 'bank', createdAt: 5 },
        { expenseId: 'e1', accountId: 'person:p1', createdAt: 6 },
        { expenseId: 'e2', accountId: 'person:gone', createdAt: 7 },
      ],
    );
    expect(packed.expenses[0]).toMatchObject({ accountId: 'bank', accountLinkedAt: 5 });
    expect(packed.expenses[1]).toMatchObject({ paidByPerson: 1, accountLinkedAt: 6 });
    expect(packed.expenses[1]).not.toHaveProperty('accountId');
    expect(packed.expenses[2]).toEqual(
      expense({ paidByDeletedPerson: true, accountLinkedAt: 7 }),
    );
    expect(packed.people[1].entries).toEqual([entry(1), { ...entry(), id: 'own' }]);
    expect(JSON.stringify(packed)).not.toContain('person:');
  });

  it('restores the entry under the new expense id and rebuilds the link', () => {
    const payload = {
      expenses: [expense({ paidByPerson: 0, accountLinkedAt: 6 })],
      people: [person('A', [entry(0), entry()])],
    };
    const [restored] = peopleForRestore(payload, ['new']);
    expect(restored.entries.map((e) => e.id)).toEqual(['new', undefined]);
    expect(restored.entries[0]).toMatchObject({ amount: 500, createdAt: LATER });
    expect(payerLinksForRestore(payload, ['new'], ['np'])).toEqual([
      { expenseId: 'new', accountId: 'person:np', createdAt: 6 },
    ]);
  });

  it('ignores bad, mismatched and duplicate indexes', () => {
    const bad = [-1, 9, 0.5, NaN, '0', null, {}] as unknown as number[];
    for (const index of bad) {
      const payload = { expenses: [expense({ paidByPerson: index })], people: [person('A', [entry(index)])] };
      expect(peopleForRestore(payload, ['n'])[0].entries.map((e) => e.id)).toEqual([undefined]);
      expect(payerLinksForRestore(payload, ['n'], ['p'])).toEqual([]);
    }
    const payload = {
      expenses: [expense({ paidByPerson: 1 })],
      people: [person('A', [entry(0)]), person('B', [entry(0), entry(0)])],
    };
    expect(peopleForRestore(payload, ['n']).map((p) => p.entries.map((e) => e.id))).toEqual([
      [undefined],
      ['n', undefined],
    ]);
  });

  it('keeps the id of an ordinary entry but never uses it for an expense entry', () => {
    const payload = {
      expenses: [expense({ paidByPerson: 0 })],
      people: [person('A', [{ ...entry(0), id: 'forged' }, { ...entry(), id: 'own' }])],
    };
    const [restored] = peopleForRestore(payload, ['new']);
    expect(restored.entries.map((e) => e.id)).toEqual(['new', 'own']);
  });

  it('adds a missing entry for a live expense and none for a binned one', () => {
    const payload = {
      expenses: [expense({ paidByPerson: 0 }), expense({ paidByPerson: 0, deletedAt: 5 })],
      people: [person('A')],
    };
    expect(peopleForRestore(payload, ['n0', 'n1'])[0].entries.map((e) => e.id)).toEqual(['n0']);
    expect(payerLinksForRestore(payload, ['n0', 'n1'], ['p'])).toHaveLength(2);
  });
});
