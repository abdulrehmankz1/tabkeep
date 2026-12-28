import {
  accountBalance,
  accountBalances,
  accountMovements,
  type AccountItem,
  type BalanceInputs,
  defaultAccountId,
  expenseAccountId,
  sortAccounts,
} from '../lib/accountBalance';
import { validateAccountName } from '../lib/accountMeta';
import {
  goalsHeld,
  monthCashflow,
  moneySummary,
  netWorth,
  totalAvailable,
} from '../lib/availableBalance';
import type { GoalEntryItem, GoalItem } from '../lib/goalProgress';
import type { IncomeItem } from '../lib/incomeTotals';

const T0 = new Date(2026, 5, 1, 12).getTime();
const DAY = 86400000;

const account = (id: string, patch: Partial<AccountItem> = {}): AccountItem => ({
  id,
  name: id,
  kind: 'cash',
  icon: 'wallet',
  color: '#A9B0A8',
  openingBalance: 0,
  balanceStartAt: T0,
  isDefault: false,
  archived: false,
  sortOrder: 0,
  createdAt: T0,
  ...patch,
});

const income = (
  id: string,
  accountId: string,
  amount: number,
  at = T0 + DAY,
  patch: Partial<IncomeItem> = {},
): IncomeItem => ({
  id,
  accountId,
  amount,
  category: 'Salary',
  date: '2026-06-02',
  time: '12:00',
  occurredAt: at,
  source: 'manual',
  createdAt: at,
  ...patch,
});

const goal = (id: string, patch: Partial<GoalItem> = {}): GoalItem => ({
  id,
  name: id,
  icon: 'gift',
  color: '#E3B35E',
  targetAmount: 100000,
  status: 'active',
  createdAt: T0,
  ...patch,
});

const entry = (
  id: string,
  goalId: string,
  accountId: string,
  kind: GoalEntryItem['kind'],
  amount: number,
  patch: Partial<GoalEntryItem> = {},
): GoalEntryItem => ({
  id,
  goalId,
  accountId,
  kind,
  amount,
  date: '2026-06-02',
  time: '12:00',
  occurredAt: T0 + DAY,
  createdAt: T0 + DAY,
  ...patch,
});

function inputs(patch: Partial<BalanceInputs> = {}): BalanceInputs {
  return {
    accounts: [
      account('primary', { isDefault: true, openingBalance: 500000 }),
      account('bank', { sortOrder: 1 }),
    ],
    incomes: [],
    expenses: [],
    links: [],
    transfers: [],
    goals: [],
    goalEntries: [],
    ...patch,
  };
}

const NOW = T0 + 30 * DAY;

describe('account balance', () => {
  it('starts at the opening balance and adds income for the right account', () => {
    const data = inputs({
      incomes: [
        income('i1', 'primary', 100000),
        income('i2', 'bank', 7),
        income('i3', 'bank', 9, T0, { deletedAt: 1 }),
      ],
    });
    expect(accountBalance('primary', data, NOW)).toBe(600000);
    expect(accountBalance('bank', data, NOW)).toBe(7);
  });

  it('ignores legacy expenses before balanceStartDate so old history never distorts the balance', () => {
    const data = inputs({
      expenses: [
        { id: 'old', amount: -999999, occurredAt: T0 - 365 * DAY },
        { id: 'new', amount: -1500, occurredAt: T0 + DAY },
        { id: 'binned', amount: -100, occurredAt: T0 + DAY, deletedAt: T0 + 2 * DAY },
      ],
    });
    expect(accountBalance('primary', data, NOW)).toBe(500000 - 1500);
  });

  it('never counts an expense dated before the start date, even when it is linked later', () => {
    const data = inputs({
      expenses: [{ id: 'late', amount: -300, occurredAt: T0 - DAY }],
      links: [{ expenseId: 'late', accountId: 'bank', createdAt: T0 + DAY }],
    });
    expect(accountBalance('bank', data, NOW)).toBe(0);
    expect(accountBalance('primary', data, NOW)).toBe(500000);
  });

  it('routes unlinked expenses to the default account and linked ones to their account', () => {
    const data = inputs({
      expenses: [
        { id: 'a', amount: -100, occurredAt: T0 + DAY },
        { id: 'b', amount: -200, occurredAt: T0 + DAY },
      ],
      links: new Map([['b', { expenseId: 'b', accountId: 'bank', createdAt: T0 + DAY }]]),
    });
    expect(accountBalance('primary', data, NOW)).toBe(500000 - 100);
    expect(accountBalance('bank', data, NOW)).toBe(-200);
    expect(expenseAccountId('a', data.links, data.accounts)).toBe('primary');
    expect(expenseAccountId('b', data.links, data.accounts)).toBe('bank');
  });

  it('an expense linked to a permanently deleted account belongs to no account', () => {
    const data = inputs({
      expenses: [{ id: 'a', amount: -100, occurredAt: T0 + DAY }],
      links: [{ expenseId: 'a', accountId: 'gone', createdAt: T0 + DAY }],
    });
    expect(expenseAccountId('a', data.links, data.accounts)).toBeUndefined();
    expect(totalAvailable(data, NOW)).toBe(500000);
  });

  it('uses the expense date when occurredAt is missing', () => {
    const data = inputs({
      expenses: [
        { id: 'a', amount: -5, date: '2026-06-05' },
        { id: 'b', amount: -7, date: '2025-01-01' },
      ],
    });
    expect(accountBalance('primary', data, NOW)).toBe(500000 - 5);
  });

  it('moves money with transfers without changing the total', () => {
    const data = inputs({
      transfers: [
        {
          id: 't1',
          fromAccountId: 'primary',
          toAccountId: 'bank',
          amount: 20000,
          date: '',
          time: '',
          occurredAt: T0 + DAY,
          createdAt: T0,
        },
        {
          id: 't2',
          fromAccountId: 'primary',
          toAccountId: 'bank',
          amount: 5,
          date: '',
          time: '',
          occurredAt: T0 + DAY,
          createdAt: T0,
          deletedAt: 9,
        },
        {
          id: 't3',
          fromAccountId: 'bank',
          toAccountId: 'bank',
          amount: 5,
          date: '',
          time: '',
          occurredAt: T0 + DAY,
          createdAt: T0,
        },
      ],
    });
    expect(accountBalance('primary', data, NOW)).toBe(480000);
    expect(accountBalance('bank', data, NOW)).toBe(20000);
    expect(totalAvailable(data, NOW)).toBe(500000);
  });

  it('goal deposits leave the account, withdrawals and purchase releases come back', () => {
    const data = inputs({
      goals: [goal('g1'), goal('g2', { status: 'completed' })],
      goalEntries: [
        entry('d1', 'g1', 'primary', 'deposit', 30000),
        entry('w1', 'g1', 'bank', 'withdraw', 10000),
        entry('d2', 'g2', 'primary', 'deposit', 50000),
        entry('p2', 'g2', 'bank', 'purchase', 50000),
        entry('dx', 'g1', 'primary', 'deposit', 999, { deletedAt: 1 }),
      ],
    });
    expect(accountBalance('primary', data, NOW)).toBe(500000 - 30000 - 50000);
    expect(accountBalance('bank', data, NOW)).toBe(10000 + 50000);
    expect(goalsHeld(data)).toBe(20000);
    expect(totalAvailable(data, NOW)).toBe(480000);
    expect(netWorth(data, NOW)).toBe(500000);
  });

  it('a goal in the bin gives its money back to the accounts', () => {
    const data = inputs({
      goals: [goal('g1', { deletedAt: 5 })],
      goalEntries: [entry('d1', 'g1', 'primary', 'deposit', 30000)],
    });
    expect(accountBalance('primary', data, NOW)).toBe(500000);
    expect(netWorth(data, NOW)).toBe(500000);
  });

  it('excludes archived and binned accounts from Available but still computes their balances', () => {
    const data = inputs({
      accounts: [
        account('primary', { isDefault: true, openingBalance: 100 }),
        account('old', { archived: true, openingBalance: 50 }),
        account('bin', { deletedAt: 1, openingBalance: 20 }),
      ],
    });
    expect(accountBalances(data, NOW).get('old')).toBe(50);
    expect(totalAvailable(data, NOW)).toBe(100);
    expect(moneySummary(data, NOW)).toEqual({ available: 100, savedInGoals: 0, netWorth: 100 });
  });

  it('ignores future-dated items until they are due', () => {
    const data = inputs({
      incomes: [income('i1', 'primary', 1000, NOW + DAY)],
      expenses: [{ id: 'x', amount: -50, occurredAt: NOW + DAY }],
    });
    expect(accountBalance('primary', data, NOW)).toBe(500000);
    expect(accountBalance('primary', data, NOW + 2 * DAY)).toBe(500950);
  });

  it('lists movements newest first with signed amounts', () => {
    const data = inputs({
      incomes: [income('i1', 'primary', 100, T0 + 3 * DAY)],
      expenses: [{ id: 'e', amount: -40, occurredAt: T0 + 2 * DAY }],
      transfers: [
        {
          id: 't',
          fromAccountId: 'primary',
          toAccountId: 'bank',
          amount: 10,
          date: '',
          time: '',
          occurredAt: T0 + DAY,
          createdAt: T0,
        },
      ],
    });
    expect(accountMovements('primary', data).map((m) => [m.kind, m.amount])).toEqual([
      ['income', 100],
      ['expense', -40],
      ['transferOut', -10],
    ]);
  });
});

describe('default account', () => {
  it('prefers the flagged usable account, then the first usable one', () => {
    expect(defaultAccountId([account('a'), account('b', { isDefault: true })])).toBe('b');
    expect(
      defaultAccountId([
        account('a', { isDefault: true, archived: true }),
        account('b', { sortOrder: 2 }),
        account('c', { sortOrder: 1 }),
      ]),
    ).toBe('c');
    expect(defaultAccountId([])).toBeUndefined();
  });

  it('sorts the default first and archived last', () => {
    const sorted = sortAccounts([
      account('x', { archived: true }),
      account('y', { sortOrder: 3 }),
      account('z', { isDefault: true, sortOrder: 9 }),
    ]);
    expect(sorted.map((a) => a.id)).toEqual(['z', 'y', 'x']);
  });

  it('validates account names', () => {
    const existing = [account('a', { name: 'Savings' })];
    expect(validateAccountName('  ', existing)).toBe('empty');
    expect(validateAccountName('savings', existing)).toBe('duplicate');
    expect(validateAccountName('savings', existing, 'a')).toBeNull();
    expect(validateAccountName('x'.repeat(31), existing)).toBe('tooLong');
    expect(validateAccountName('JazzCash', existing)).toBeNull();
  });
});

describe('month cashflow', () => {
  it('keeps income and spending apart', () => {
    const incomes = [
      income('i', 'primary', 1000, T0, { date: '2026-06-01' }),
      income('j', 'primary', 1, T0, { date: '2026-07-01' }),
    ];
    expect(
      monthCashflow(
        incomes,
        [
          { amount: -300, date: '2026-06-03' },
          { amount: -1, date: '2026-06-03', deletedAt: 1 },
        ],
        '2026-06',
      ),
    ).toEqual({
      income: 1000,
      spent: 300,
      net: 700,
    });
  });
});
