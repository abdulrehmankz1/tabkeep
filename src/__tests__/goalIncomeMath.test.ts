import {
  canWithdraw,
  goalHeld,
  goalProgress,
  goalSaved,
  type GoalEntryItem,
  type GoalItem,
  sortGoals,
  totalSavedInGoals,
} from '../lib/goalProgress';
import {
  addIncomeCategory,
  DEFAULT_INCOME_CATEGORIES,
  resolveIncomeCategory,
  sanitizeIncomeCategories,
} from '../lib/incomeCategories';
import {
  incomeByCategory,
  incomeTotalForMonth,
  type IncomeItem,
  totalIncome,
} from '../lib/incomeTotals';

const NOW = new Date(2026, 5, 15).getTime();
const goal = (p: Partial<GoalItem> = {}): GoalItem => ({
  id: 'g',
  name: 'G',
  icon: 'gift',
  color: '#fff',
  targetAmount: 100000,
  status: 'active',
  createdAt: 1,
  ...p,
});
const e = (
  kind: GoalEntryItem['kind'],
  amount: number,
  p: Partial<GoalEntryItem> = {},
): GoalEntryItem => ({
  id: `${kind}${amount}`,
  goalId: 'g',
  accountId: 'primary',
  kind,
  amount,
  date: '2026-06-01',
  time: '',
  occurredAt: 1,
  createdAt: 1,
  ...p,
});
const inc = (
  amount: number,
  date: string,
  category = 'Salary',
  p: Partial<IncomeItem> = {},
): IncomeItem => ({
  id: `${amount}${date}`,
  accountId: 'primary',
  amount,
  category,
  date,
  time: '',
  occurredAt: 1,
  source: 'manual',
  createdAt: 1,
  ...p,
});

describe('goal math', () => {
  it('saved counts deposits minus withdrawals; held also subtracts the released purchase', () => {
    const entries = [e('deposit', 60000), e('withdraw', 10000), e('deposit', 5, { deletedAt: 1 })];
    expect(goalSaved(entries)).toBe(50000);
    expect(goalHeld(entries)).toBe(50000);
    expect(goalHeld([...entries, e('purchase', 50000)])).toBe(0);
    expect(goalSaved([...entries, e('purchase', 50000)])).toBe(50000);
    expect(canWithdraw(50000, 50001)).toBe(false);
  });

  it('progress reports percent, remaining and the monthly amount needed', () => {
    const p = goalProgress(
      goal({ targetDate: new Date(2026, 8, 15).getTime() }),
      [e('deposit', 40000)],
      NOW,
    );
    expect(p).toMatchObject({
      saved: 40000,
      remaining: 60000,
      percent: 40,
      monthsLeft: 3,
      monthlyNeeded: 20000,
      overdue: false,
      isReached: false,
    });
    expect(goalProgress(goal({ targetDate: NOW - 1 }), [], NOW).overdue).toBe(true);
    expect(goalProgress(goal(), [e('deposit', 150000)], NOW)).toMatchObject({
      percent: 100,
      isReached: true,
      remaining: 0,
    });
  });

  it('pots of binned goals do not count, archived ones do', () => {
    const goals = [
      goal({ id: 'a' }),
      goal({ id: 'b', status: 'archived' }),
      goal({ id: 'c', deletedAt: 1 }),
    ];
    const entries = ['a', 'b', 'c'].map((id) => e('deposit', 100, { id, goalId: id }));
    expect(totalSavedInGoals(goals, entries)).toBe(200);
    expect(sortGoals(goals).map((g) => g.status)).toEqual(['active', 'active', 'archived']);
  });
});

describe('income math', () => {
  it('totals live income by month and category', () => {
    const list = [
      inc(100, '2026-06-01'),
      inc(50, '2026-06-20', 'Gift'),
      inc(70, '2026-07-01'),
      inc(9, '2026-06-02', 'Gift', { deletedAt: 1 }),
    ];
    expect(totalIncome(list)).toBe(220);
    expect(incomeTotalForMonth(list, '2026-06')).toBe(150);
    expect(incomeByCategory(list, '2026-06')).toEqual([
      { name: 'Salary', total: 100 },
      { name: 'Gift', total: 50 },
    ]);
  });

  it('has built-in categories and validates custom ones', () => {
    expect(DEFAULT_INCOME_CATEGORIES.map((c) => c.name)).toEqual([
      'Salary',
      'Business',
      'Gift',
      'Other',
    ]);
    expect(addIncomeCategory([], { name: 'salary', icon: 'tag', color: '#8FB3E0' }).ok).toBe(false);
    const added = addIncomeCategory(
      [],
      { name: 'Freelance', icon: 'briefcase', color: '#8FB3E0' },
      () => 'x',
    );
    expect(added.ok && added.customs.map((c) => c.name)).toEqual(['Freelance']);
    expect(
      sanitizeIncomeCategories([{ id: 'a', name: 'Gift', icon: 'gift', color: '#8FB3E0' }]),
    ).toEqual([]);
    expect(resolveIncomeCategory('Salary', [], false, 'en')).toMatchObject({
      label: 'Salary',
      kind: 'builtin',
    });
    expect(resolveIncomeCategory('Mystery', [], false, 'en').kind).toBe('unknown');
  });
});
