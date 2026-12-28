import {
  type AccountItem,
  accountBalances,
  accountMovements,
  type BalanceInputs,
  defaultAccountId,
  type ExpenseLike,
  type ExpenseLink,
  type TransferItem,
} from '../lib/accountBalance';
import { balanceStartFor, openingBalanceFrom } from '../lib/accountForm';
import { moneySummary, totalAvailable, totalSpent } from '../lib/availableBalance';
import {
  formatPercent,
  type GoalEntryItem,
  goalHeld,
  type GoalItem,
  goalProgress,
  goalSaved,
  monthsUntil,
} from '../lib/goalProgress';
import type { IncomeItem } from '../lib/incomeTotals';

const hostProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const originalTz = hostProcess.env.TZ;
const setZone = (tz: string) => {
  hostProcess.env.TZ = tz;
};
afterEach(() => {
  if (originalTz === undefined) delete hostProcess.env.TZ;
  else hostProcess.env.TZ = originalTz;
});

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86400000;
const T0 = Date.UTC(2026, 0, 1, 4);
const NOW = T0 + 200 * DAY;

const acc = (id: string, over: Partial<AccountItem> = {}): AccountItem => ({
  id,
  name: id,
  kind: 'other',
  icon: 'wallet',
  color: '#A9B0A8',
  openingBalance: 0,
  balanceStartAt: T0,
  isDefault: false,
  archived: false,
  sortOrder: 0,
  createdAt: T0,
  ...over,
});
const inc = (
  id: string,
  accountId: string,
  amount: number,
  at: number,
  deletedAt?: number,
): IncomeItem => ({
  id,
  accountId,
  amount,
  category: 'Salary',
  date: '',
  time: '',
  occurredAt: at,
  source: 'manual',
  createdAt: at,
  deletedAt,
});
const exp = (id: string, amount: number, at: number, deletedAt?: number): ExpenseLike => ({
  id,
  amount: -Math.abs(amount),
  occurredAt: at,
  deletedAt,
});
const xfer = (
  id: string,
  from: string,
  to: string,
  amount: number,
  at: number,
  deletedAt?: number,
): TransferItem => ({
  id,
  fromAccountId: from,
  toAccountId: to,
  amount,
  date: '',
  time: '',
  occurredAt: at,
  createdAt: at,
  deletedAt,
});
const goal = (id: string, over: Partial<GoalItem> = {}): GoalItem => ({
  id,
  name: id,
  icon: 'tag',
  color: '#fff',
  targetAmount: 100000,
  status: 'active',
  createdAt: T0,
  ...over,
});
const gentry = (
  id: string,
  goalId: string,
  accountId: string,
  kind: GoalEntryItem['kind'],
  amount: number,
  at: number,
  deletedAt?: number,
): GoalEntryItem => ({
  id,
  goalId,
  accountId,
  kind,
  amount,
  date: '',
  time: '',
  occurredAt: at,
  createdAt: at,
  deletedAt,
});

function realistic(): BalanceInputs {
  const accounts = [
    acc('cash', { name: 'Cash', kind: 'cash', isDefault: true, openingBalance: 1500000 }),
    acc('hbl', { name: 'HBL', kind: 'bank', openingBalance: 25000000, sortOrder: 1 }),
    acc('jazz', { name: 'JazzCash', kind: 'wallet', openingBalance: 300000, sortOrder: 2 }),
    acc('savings', { name: 'Savings', kind: 'savings', openingBalance: 0, sortOrder: 3 }),
  ];
  return {
    accounts,
    incomes: [
      inc('salary', 'hbl', 15000000, T0 + 5 * DAY),
      inc('freelance', 'jazz', 2495050, T0 + 8 * DAY),
    ],
    expenses: [
      exp('old', 999999, T0 - 10 * DAY),
      exp('lunch', 85000, T0 + 1 * DAY),
      exp('rent', 3500000, T0 + 2 * DAY),
      exp('bill', 680001, T0 + 3 * DAY),
    ],
    links: [{ expenseId: 'rent', accountId: 'hbl', createdAt: T0 + 2 * DAY }],
    transfers: [
      xfer('atm', 'hbl', 'cash', 2000000, T0 + 6 * DAY),
      xfer('topup', 'hbl', 'jazz', 500000, T0 + 7 * DAY),
    ],
    goals: [goal('bike', { targetAmount: 15000000 })],
    goalEntries: [gentry('d1', 'bike', 'savings', 'deposit', 1000000, T0 + 9 * DAY)],
  };
}

function withSavingsFunded(i: BalanceInputs): BalanceInputs {
  return {
    ...i,
    transfers: [...i.transfers, xfer('fund', 'hbl', 'savings', 3000000, T0 + 8 * DAY)],
  };
}

describe('QA finance: realistic multi-account scenario', () => {
  it('computes each balance, Available, net worth and Spent by the documented rules', () => {
    const i = withSavingsFunded(realistic());
    const b = accountBalances(i, NOW);
    expect(b.get('cash')).toBe(1500000 - 85000 - 680001 + 2000000);
    expect(b.get('hbl')).toBe(25000000 + 15000000 - 3500000 - 2000000 - 500000 - 3000000);
    expect(b.get('jazz')).toBe(300000 + 2495050 + 500000);
    expect(b.get('savings')).toBe(3000000 - 1000000);
    const sum = [...b.values()].reduce((s, v) => s + v, 0);
    expect(totalAvailable(i, NOW)).toBe(sum);
    expect(moneySummary(i, NOW)).toEqual({
      available: sum,
      savedInGoals: 1000000,
      netWorth: sum + 1000000,
    });
    const spent = totalSpent(
      i.expenses.map((e) => ({ amount: e.amount, date: '2026-01-02', deletedAt: e.deletedAt })),
    );
    expect(spent).toBe(999999 + 85000 + 3500000 + 680001);
  });

  it('net worth equals opening + income − expenses counted against accounts, whatever moves between pots', () => {
    const i = withSavingsFunded(realistic());
    const opening = i.accounts.reduce((s, a) => s + a.openingBalance, 0);
    expect(moneySummary(i, NOW).netWorth).toBe(
      opening + 15000000 + 2495050 - 85000 - 3500000 - 680001,
    );
  });

  it('archived account drops out of Available but keeps its history and its own balance', () => {
    const i = withSavingsFunded(realistic());
    const before = totalAvailable(i, NOW);
    const jazzBalance = accountBalances(i, NOW).get('jazz')!;
    const archived = {
      ...i,
      accounts: i.accounts.map((a) => (a.id === 'jazz' ? { ...a, archived: true } : a)),
    };
    expect(totalAvailable(archived, NOW)).toBe(before - jazzBalance);
    expect(accountBalances(archived, NOW).get('jazz')).toBe(jazzBalance);
    expect(
      accountMovements('jazz', archived)
        .map((m) => m.id)
        .sort(),
    ).toEqual(['freelance', 'topup']);
  });

  it('deleted (binned) entries never count, and undoing the delete brings them back exactly', () => {
    const i = realistic();
    const base = accountBalances(i, NOW);
    const binned: BalanceInputs = {
      ...i,
      incomes: i.incomes.map((x) => ({ ...x, deletedAt: NOW - 1 })),
      expenses: i.expenses.map((x) => ({ ...x, deletedAt: NOW - 1 })),
      transfers: i.transfers.map((x) => ({ ...x, deletedAt: NOW - 1 })),
      goalEntries: i.goalEntries.map((x) => ({ ...x, deletedAt: NOW - 1 })),
    };
    const empty = accountBalances(binned, NOW);
    for (const a of i.accounts) expect(empty.get(a.id)).toBe(a.openingBalance);
    expect(accountMovements('hbl', binned)).toEqual([]);
    expect(accountBalances(i, NOW)).toEqual(base);
  });

  it('a goal in the bin gives its money back to the accounts and leaves net worth unchanged', () => {
    const i = withSavingsFunded(realistic());
    const before = moneySummary(i, NOW);
    const binned = { ...i, goals: i.goals.map((g) => ({ ...g, deletedAt: NOW - 1 })) };
    const after = moneySummary(binned, NOW);
    expect(after.savedInGoals).toBe(0);
    expect(after.available).toBe(before.available + 1000000);
    expect(after.netWorth).toBe(before.netWorth);
  });
});

describe('QA finance: randomized properties (seeded)', () => {
  const ACCOUNTS = ['cash', 'hbl', 'jazz', 'savings'];

  function randomInputs(rand: () => number): BalanceInputs {
    const r = (n: number) => Math.floor(rand() * n);
    const pickAcc = () => ACCOUNTS[r(ACCOUNTS.length)];
    const time = () => T0 + r(300) * DAY - 50 * DAY + r(DAY);
    const amount = () => 1 + r(rand() < 0.1 ? 999_999_999_999 : 5_000_000);
    const accounts = ACCOUNTS.map((id, k) =>
      acc(id, {
        isDefault: k === 0,
        openingBalance: r(3) === 0 ? -r(1_000_000) : r(100_000_000),
        balanceStartAt: T0 + (r(3) - 1) * DAY * r(30),
        archived: k > 0 && rand() < 0.15,
        sortOrder: k,
      }),
    );
    const n = 5 + r(40);
    const expenses: ExpenseLike[] = [];
    const links: ExpenseLink[] = [];
    for (let k = 0; k < n; k++) {
      const at = time();
      expenses.push(exp(`e${k}`, amount(), at, rand() < 0.1 ? at + 1 : undefined));
      if (rand() < 0.6)
        links.push({ expenseId: `e${k}`, accountId: pickAcc(), createdAt: at + r(10) * DAY });
    }
    const goals = [goal('g1'), goal('g2', { deletedAt: rand() < 0.3 ? NOW : undefined })];
    const goalEntries: GoalEntryItem[] = [];
    for (let k = 0; k < r(10); k++)
      goalEntries.push(
        gentry(
          `ge${k}`,
          goals[r(2)].id,
          pickAcc(),
          (['deposit', 'withdraw', 'purchase'] as const)[r(3)],
          amount(),
          time(),
        ),
      );
    return {
      accounts,
      incomes: Array.from({ length: r(15) }, (_, k) =>
        inc(`i${k}`, pickAcc(), amount(), time(), rand() < 0.1 ? 1 : undefined),
      ),
      expenses,
      links,
      transfers: Array.from({ length: r(10) }, (_, k) => {
        const from = pickAcc();
        let to = pickAcc();
        if (to === from) to = ACCOUNTS[(ACCOUNTS.indexOf(from) + 1) % ACCOUNTS.length];
        return xfer(`t${k}`, from, to, amount(), time(), rand() < 0.1 ? 1 : undefined);
      }),
      goals,
      goalEntries,
    };
  }

  function reference(i: BalanceInputs, now: number): Map<string, number> {
    const out = new Map(i.accounts.map((a) => [a.id, a.openingBalance]));
    const bump = (id: string, d: number) => out.has(id) && out.set(id, out.get(id)! + d);
    const def = defaultAccountId(i.accounts);
    const links = new Map((i.links as ExpenseLink[]).map((l) => [l.expenseId, l]));
    for (const x of i.incomes) if (!x.deletedAt && x.occurredAt <= now) bump(x.accountId, x.amount);
    for (const e of i.expenses) {
      if (e.deletedAt || e.occurredAt! > now) continue;
      const link = links.get(e.id);
      const owner = i.accounts.find((a) => a.id === (link ? link.accountId : def));
      if (!owner) continue;
      if (e.occurredAt! >= owner.balanceStartAt) bump(owner.id, e.amount);
    }
    for (const t of i.transfers) {
      if (t.deletedAt || t.occurredAt > now) continue;
      bump(t.fromAccountId, -t.amount);
      bump(t.toAccountId, t.amount);
    }
    const liveGoals = new Set(i.goals.filter((g) => !g.deletedAt).map((g) => g.id));
    for (const g of i.goalEntries) {
      if (g.deletedAt || !liveGoals.has(g.goalId) || g.occurredAt > now) continue;
      bump(g.accountId, g.kind === 'deposit' ? -g.amount : g.amount);
    }
    return out;
  }

  const spentOf = (i: BalanceInputs) =>
    totalSpent(
      i.expenses.map((e) => ({ amount: e.amount, date: '2026-01-01', deletedAt: e.deletedAt })),
    );

  it('matches an independent reference implementation over 500 random ledgers', () => {
    const rand = mulberry32(0xc0ffee);
    for (let run = 0; run < 500; run++) {
      const i = randomInputs(rand);
      const b = accountBalances(i, NOW);
      expect(b).toEqual(reference(i, NOW));
      for (const v of b.values()) expect(Number.isSafeInteger(v)).toBe(true);
    }
  });

  it('account history (movements) always adds up to the shown balance', () => {
    const rand = mulberry32(2024);
    for (let run = 0; run < 300; run++) {
      const i = randomInputs(rand);
      const b = accountBalances(i, NOW);
      for (const a of i.accounts) {
        const moves = accountMovements(a.id, i).filter((m) => m.occurredAt <= NOW);
        expect(a.openingBalance + moves.reduce((s, m) => s + m.amount, 0)).toBe(b.get(a.id));
      }
    }
  });

  it('(1) conservation: a transfer between usable accounts never changes Available, net worth or Spent', () => {
    const rand = mulberry32(42);
    for (let run = 0; run < 300; run++) {
      const i = randomInputs(rand);
      const usable = i.accounts.filter((a) => !a.archived).map((a) => a.id);
      if (usable.length < 2) continue;
      const before = moneySummary(i, NOW);
      const spent = spentOf(i);
      const amt = 1 + Math.floor(rand() * 999_999_999_999);
      const moved = {
        ...i,
        transfers: [
          ...i.transfers,
          xfer('new', usable[0], usable[1], amt, NOW - Math.floor(rand() * DAY)),
        ],
      };
      expect(moneySummary(moved, NOW)).toEqual(before);
      expect(spentOf(moved)).toBe(spent);
      const b0 = accountBalances(i, NOW);
      const b1 = accountBalances(moved, NOW);
      expect(b1.get(usable[0])! - b0.get(usable[0])!).toBe(-amt);
      expect(b1.get(usable[1])! - b0.get(usable[1])!).toBe(amt);
    }
  });

  it('(2) goal deposit lowers the account and Available but not net worth or Spent; withdraw restores it', () => {
    const rand = mulberry32(7);
    for (let run = 0; run < 300; run++) {
      const raw = randomInputs(rand);
      const i = { ...raw, goals: [...raw.goals, goal('gq')] };
      const accountId = ACCOUNTS[Math.floor(rand() * 4)];
      const usable = !i.accounts.find((a) => a.id === accountId)!.archived;
      const amt = 1 + Math.floor(rand() * 50_000_000);
      const before = moneySummary(i, NOW);
      const bal0 = accountBalances(i, NOW).get(accountId)!;
      const dep = {
        ...i,
        goalEntries: [...i.goalEntries, gentry('dep', 'gq', accountId, 'deposit', amt, NOW - 5)],
      };
      const afterDep = moneySummary(dep, NOW);
      expect(accountBalances(dep, NOW).get(accountId)).toBe(bal0 - amt);
      expect(afterDep.available).toBe(before.available - (usable ? amt : 0));
      if (usable) expect(afterDep.netWorth).toBe(before.netWorth);
      expect(spentOf(dep)).toBe(spentOf(i));
      const back = {
        ...dep,
        goalEntries: [...dep.goalEntries, gentry('wd', 'gq', accountId, 'withdraw', amt, NOW - 1)],
      };
      expect(accountBalances(back, NOW)).toEqual(accountBalances(i, NOW));
      expect(moneySummary(back, NOW).available).toBe(before.available);
    }
  });

  it('future-dated items never count until their time comes', () => {
    const rand = mulberry32(99);
    for (let run = 0; run < 100; run++) {
      const i = randomInputs(rand);
      const later = NOW + 1 + Math.floor(rand() * 30 * DAY);
      const future = {
        ...i,
        incomes: [...i.incomes, inc('fi', 'cash', 12345, later)],
        expenses: [...i.expenses, exp('fe', 999, later)],
        transfers: [...i.transfers, xfer('ft', 'cash', 'hbl', 777, later)],
        goalEntries: [...i.goalEntries, gentry('fg', 'g1', 'cash', 'deposit', 555, later)],
      };
      expect(accountBalances(future, NOW)).toEqual(accountBalances(i, NOW));
      expect(accountBalances(future, later).get('cash')).toBe(
        accountBalances(i, later).get('cash')! + 12345 - 999 - 777 - 555,
      );
    }
  });
});

describe('QA finance: goal mark-as-bought math', () => {
  const base = () => {
    const i = realistic();
    return {
      ...i,
      goalEntries: [
        gentry('d1', 'bike', 'cash', 'deposit', 1000000, T0 + 9 * DAY),
        gentry('d2', 'bike', 'hbl', 'deposit', 500050, T0 + 10 * DAY),
      ],
    };
  };

  it('with an expense: pot nets to 0, the account pays the price, Spent rises by the price', () => {
    const i = base();
    const before = moneySummary(i, NOW);
    const cash0 = accountBalances(i, NOW).get('cash')!;
    const price = 1400000;
    const bought: BalanceInputs = {
      ...i,
      goals: [{ ...i.goals[0], status: 'completed', completedAt: NOW - 1 }],
      expenses: [...i.expenses, exp('buy', price, NOW - 2)],
      links: [
        ...(i.links as ExpenseLink[]),
        { expenseId: 'buy', accountId: 'cash', createdAt: NOW - 2 },
      ],
      goalEntries: [...i.goalEntries, gentry('p', 'bike', 'cash', 'purchase', 1500050, NOW - 2)],
    };
    expect(goalHeld(bought.goalEntries)).toBe(0);
    expect(goalSaved(bought.goalEntries)).toBe(1500050);
    expect(accountBalances(bought, NOW).get('cash')).toBe(cash0 + 1500050 - price);
    const after = moneySummary(bought, NOW);
    expect(after.savedInGoals).toBe(0);
    expect(after.netWorth).toBe(before.netWorth - price);
    expect(goalProgress(bought.goals[0], bought.goalEntries, NOW)).toMatchObject({
      percent: 10,
      isCompleted: true,
    });
  });

  it('without an expense: the whole pot goes back to the chosen account, Spent unchanged', () => {
    const i = base();
    const before = moneySummary(i, NOW);
    const bought: BalanceInputs = {
      ...i,
      goals: [{ ...i.goals[0], status: 'completed', completedAt: NOW - 1 }],
      goalEntries: [...i.goalEntries, gentry('p', 'bike', 'jazz', 'purchase', 1500050, NOW - 2)],
    };
    const after = moneySummary(bought, NOW);
    expect(after.netWorth).toBe(before.netWorth);
    expect(after.available).toBe(before.available + 1500050);
    expect(spentOf2(bought)).toBe(spentOf2(i));
  });

  const spentOf2 = (i: BalanceInputs) =>
    totalSpent(i.expenses.map((e) => ({ amount: e.amount, date: 'x' })));
});

describe('QA finance: balanceStartAt boundaries and timezones', () => {
  const START = Date.UTC(2026, 2, 10, 19, 0, 0);
  const one = (expense: ExpenseLike, link?: ExpenseLink) =>
    accountBalances(
      {
        accounts: [acc('a', { isDefault: true, balanceStartAt: START, openingBalance: 100 })],
        incomes: [],
        expenses: [expense],
        links: link ? [link] : [],
        transfers: [],
        goals: [],
        goalEntries: [],
      },
      START + 10 * DAY,
    ).get('a');

  it('counts an expense exactly at the start and 1 ms after, not 1 ms before', () => {
    expect(one(exp('x', 40, START))).toBe(60);
    expect(one(exp('x', 40, START + 1))).toBe(60);
    expect(one(exp('x', 40, START - 1))).toBe(100);
  });

  it('a backdated expense never counts, whenever its link was made', () => {
    expect(
      one(exp('x', 40, START - DAY), { expenseId: 'x', accountId: 'a', createdAt: START }),
    ).toBe(100);
    expect(
      one(exp('x', 40, START - DAY), { expenseId: 'x', accountId: 'a', createdAt: START - 1 }),
    ).toBe(100);
    expect(one(exp('x', 40, START), { expenseId: 'x', accountId: 'a', createdAt: START - 1 })).toBe(
      60,
    );
  });

  it.each(['Asia/Karachi', 'America/St_Johns', 'Pacific/Kiritimati', 'UTC'])(
    'start picked for a past day is local midnight in %s and the midnight edge is exact',
    (tz) => {
      setZone(tz);
      const now = new Date(2026, 4, 20, 0, 0, 30);
      const picked = new Date(2026, 4, 18, 15, 45);
      const start = balanceStartFor(picked, now);
      expect(start).toBe(new Date(2026, 4, 18).getTime());
      expect(new Date(start).getHours()).toBe(0);
      const at = (ms: number) =>
        accountBalances(
          {
            accounts: [acc('a', { isDefault: true, balanceStartAt: start })],
            incomes: [],
            expenses: [exp('x', 5, ms)],
            links: [],
            transfers: [],
            goals: [],
            goalEntries: [],
          },
          now.getTime(),
        ).get('a');
      expect(at(new Date(2026, 4, 17, 23, 59, 59, 999).getTime())).toBe(0);
      expect(at(new Date(2026, 4, 18, 0, 0, 0, 0).getTime())).toBe(-5);
      expect(balanceStartFor(new Date(2026, 4, 20, 0, 0, 1), now)).toBe(now.getTime());
      expect(balanceStartFor(new Date(2026, 4, 19, 23, 59), now)).toBe(
        new Date(2026, 4, 19).getTime(),
      );
    },
  );

  it('a date-only expense (no occurredAt) is placed at local midnight in Karachi', () => {
    setZone('Asia/Karachi');
    const start = new Date(2026, 4, 18).getTime();
    const r = accountBalances(
      {
        accounts: [acc('a', { isDefault: true, balanceStartAt: start })],
        incomes: [],
        expenses: [
          { id: 'd1', amount: -7, date: '2026-05-18' },
          { id: 'd2', amount: -11, date: '2026-05-17' },
        ],
        links: [],
        transfers: [],
        goals: [],
        goalEntries: [],
      },
      start + 5 * DAY,
    );
    expect(r.get('a')).toBe(-7);
  });
});

describe('QA finance: rounding and large values', () => {
  it('parses opening balances to integer paisas', () => {
    expect(openingBalanceFrom('249.50')).toEqual({ ok: true, paisas: 24950 });
    expect(openingBalanceFrom('0.01')).toEqual({ ok: true, paisas: 1 });
    expect(openingBalanceFrom('9999999999')).toEqual({ ok: true, paisas: 999_999_999_900 });
    expect(openingBalanceFrom('')).toEqual({ ok: true, paisas: 0 });
    expect(openingBalanceFrom('0')).toEqual({ ok: true, paisas: 0 });
    expect(openingBalanceFrom('99999999999').ok).toBe(false);
  });

  it('sums the largest amounts across many accounts without losing a paisa', () => {
    const MAX = 999_999_999_900;
    const accounts = Array.from({ length: 20 }, (_, k) =>
      acc(`a${k}`, { isDefault: k === 0, openingBalance: MAX }),
    );
    const i: BalanceInputs = {
      accounts,
      incomes: accounts.map((a, k) => inc(`i${k}`, a.id, MAX, T0 + 1)),
      expenses: [exp('e', 1, T0 + 2)],
      links: [],
      transfers: [xfer('t', 'a0', 'a1', MAX, T0 + 3)],
      goals: [goal('g')],
      goalEntries: [gentry('d', 'g', 'a2', 'deposit', 1, T0 + 4)],
    };
    const s = moneySummary(i, NOW);
    expect(s.available).toBe(40 * MAX - 2);
    expect(s.netWorth).toBe(40 * MAX - 1);
    expect(Number.isSafeInteger(s.netWorth)).toBe(true);
  });

  it('negative opening balance (overdraft) carries through and rounds a stray fraction', () => {
    const i: BalanceInputs = {
      accounts: [
        acc('od', { isDefault: true, openingBalance: -2495050 }),
        acc('x', { openingBalance: 0.6 }),
      ],
      incomes: [inc('s', 'od', 2495051, T0 + 1)],
      expenses: [],
      links: [],
      transfers: [],
      goals: [],
      goalEntries: [],
    };
    const b = accountBalances(i, NOW);
    expect(b.get('od')).toBe(1);
    expect(b.get('x')).toBe(1);
  });

  it('expense amounts count by magnitude whatever their sign', () => {
    const i: BalanceInputs = {
      accounts: [acc('a', { isDefault: true })],
      incomes: [],
      expenses: [
        { id: 'neg', amount: -24950, occurredAt: T0 + 1 },
        { id: 'pos', amount: 1, occurredAt: T0 + 1 },
      ],
      links: [],
      transfers: [],
      goals: [],
      goalEntries: [],
    };
    expect(accountBalances(i, NOW).get('a')).toBe(-24951);
  });
});

describe('QA finance: goal percent and progress', () => {
  const g = (over: Partial<GoalItem> = {}) => goal('g', { targetAmount: 100000, ...over });
  const dep = (amount: number) => gentry(`d${amount}`, 'g', 'a', 'deposit', amount, T0);

  it('target 0 never divides by zero', () => {
    expect(goalProgress(g({ targetAmount: 0 }), [], NOW)).toMatchObject({
      percent: 0,
      fraction: 0,
      remaining: 0,
    });
    const p = goalProgress(g({ targetAmount: 0 }), [dep(5)], NOW);
    expect(p.percent).toBe(100);
    expect(Number.isFinite(p.fraction)).toBe(true);
  });

  it('floors so 99.999% never reads as 100%, and over-funding caps at 100', () => {
    expect(goalProgress(g(), [dep(99999)], NOW)).toMatchObject({
      percent: 99,
      isReached: false,
      remaining: 1,
    });
    expect(goalProgress(g(), [dep(100000)], NOW)).toMatchObject({
      percent: 100,
      isReached: true,
      remaining: 0,
    });
    expect(goalProgress(g(), [dep(250000)], NOW)).toMatchObject({
      percent: 100,
      fraction: 1,
      remaining: 0,
      saved: 250000,
    });
    expect(formatPercent(150)).toBe('100%');
    expect(formatPercent(-3)).toBe('0%');
    expect(formatPercent(NaN)).toBe('0%');
  });

  it('withdrawing more than saved clamps saved at 0', () => {
    expect(goalSaved([dep(100), gentry('w', 'g', 'a', 'withdraw', 300, T0)])).toBe(0);
  });

  it('completed goals report no plan and are not overdue', () => {
    const p = goalProgress(g({ status: 'completed', targetDate: NOW - 30 * DAY }), [dep(10)], NOW);
    expect(p).toMatchObject({
      isCompleted: true,
      overdue: false,
      monthsLeft: null,
      monthlyNeeded: null,
    });
  });

  it('a target date in the past is overdue and needs the full remainder now', () => {
    const p = goalProgress(g({ targetDate: NOW - 40 * DAY }), [dep(30000)], NOW);
    expect(p).toMatchObject({ overdue: true, monthsLeft: 0, monthlyNeeded: 70000 });
  });

  it.each(['Asia/Karachi', 'America/St_Johns'])(
    'a target date of today is not overdue until the day is over (%s)',
    (tz) => {
      setZone(tz);
      const targetDate = new Date(2026, 6, 15, 12, 0).getTime();
      const evening = new Date(2026, 6, 15, 21, 30).getTime();
      const nextDay = new Date(2026, 6, 16, 0, 0, 1).getTime();
      expect(goalProgress(g({ targetDate }), [dep(1)], evening)).toMatchObject({
        overdue: false,
        monthsLeft: 0,
        monthlyNeeded: 100000,
      });
      expect(goalProgress(g({ targetDate }), [dep(1)], nextDay).overdue).toBe(true);
      expect(goalProgress(g({ targetDate }), [dep(100000)], nextDay).overdue).toBe(false);
    },
  );

  it('monthly needed rounds up to whole rupees and months count partial months', () => {
    setZone('Asia/Karachi');
    const now = new Date(2026, 0, 15, 10).getTime();
    expect(monthsUntil(new Date(2026, 2, 10, 12).getTime(), now)).toBe(2);
    expect(monthsUntil(new Date(2026, 1, 20, 12).getTime(), now)).toBe(2);
    expect(monthsUntil(new Date(2026, 0, 20, 12).getTime(), now)).toBe(1);
    const p = goalProgress(
      g({ targetAmount: 100001, targetDate: new Date(2026, 3, 15, 12).getTime() }),
      [],
      now,
    );
    expect(p.monthsLeft).toBe(3);
    expect(p.monthlyNeeded).toBe(33400);
    expect(p.monthlyNeeded! * p.monthsLeft!).toBeGreaterThanOrEqual(100001);
  });
});
