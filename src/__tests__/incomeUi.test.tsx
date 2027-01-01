import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockAddExpense = jest.fn().mockResolvedValue('new-expense');
const mockUpdateExpense = jest.fn().mockResolvedValue(undefined);
const mockAddIncome = jest.fn().mockResolvedValue('new-income');
const mockUpdateIncome = jest.fn().mockResolvedValue(undefined);
const mockSetExpenseAccount = jest.fn().mockResolvedValue(undefined);
const mockDeleteIncome = jest.fn().mockResolvedValue(true);
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
let mockChip: { value?: string; onChange: (id: string) => void } | undefined;

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 10, 12).getTime();

function account(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: id === 'primary' ? 'Primary' : id[0].toUpperCase() + id.slice(1),
    kind: 'cash',
    icon: 'wallet',
    color: '#9DD08A',
    openingBalance: 0,
    balanceStartAt: 0,
    isDefault: id === 'primary',
    archived: false,
    sortOrder: 0,
    createdAt: 0,
    ...extra,
  };
}

function income(id: string, extra: Record<string, unknown> = {}) {
  const occurredAt = (extra.occurredAt as number | undefined) ?? T0;
  const d = new Date(occurredAt);
  return {
    id,
    accountId: 'primary',
    amount: 500000,
    category: 'Salary',
    note: undefined as string | undefined,
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    time: '12:00 PM',
    occurredAt,
    source: 'manual',
    createdAt: occurredAt,
    ...extra,
  };
}

const mockAccountsState = {
  accounts: [account('primary'), account('savings', { sortOrder: 1 })],
  links: new Map<string, { expenseId: string; accountId: string; createdAt: number }>(),
  setExpenseAccount: (...a: unknown[]) => mockSetExpenseAccount(...a),
};
const mockIncomeState = {
  incomes: [] as ReturnType<typeof income>[],
  hydrated: true,
  addIncome: (...a: unknown[]) => mockAddIncome(...a),
  updateIncome: (...a: unknown[]) => mockUpdateIncome(...a),
};
const mockExpenses = [
  {
    id: 'x1',
    note: 'Lunch',
    amount: -120000,
    category: 'Bills',
    date: '2026-12-02',
    time: '1:00 PM',
    occurredAt: new Date(2026, 11, 2).getTime(),
  },
];

jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../lib/navGuard', () => ({
  safeBack: () => mockBack(),
  safeReplace: jest.fn(),
  safePush: (href: unknown) => mockPush(href),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/NumericKeypad', () => ({
  KEY_HEIGHT: 56,
  KEY_HEIGHT_COMPACT: 48,
  NumericKeypad: () => null,
}));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));
jest.mock('../components/accounts', () => ({
  AccountPickerChip: (p: { value?: string; onChange: (id: string) => void }) => {
    mockChip = p;
    return null;
  },
  PayerPickerChip: (p: { accountId?: string; onSelectAccount: (id: string) => void }) => {
    mockChip = { value: p.accountId, onChange: p.onSelectAccount };
    return null;
  },
  PayerDebtNote: () => null,
}));
jest.mock('../store/useCategoriesStore', () => ({
  useCategoryResolver: () => (c: string) => ({ label: c, icon: 'tag', kind: 'builtin' }),
  useCustomCategories: () => jest.requireActual('../lib/categories').DEFAULT_CATEGORIES,
}));
jest.mock('../store/useExpensesStore', () => {
  const state = {
    get expenses() {
      return mockExpenses;
    },
    addExpense: (...a: unknown[]) => mockAddExpense(...a),
    updateExpense: (...a: unknown[]) => mockUpdateExpense(...a),
  };
  return { useExpensesStore: (sel: (s: typeof state) => unknown) => sel(state) };
});
jest.mock('../store/useAccountsStore', () => {
  const useAccountsStore = (sel: (s: typeof mockAccountsState) => unknown) =>
    sel(mockAccountsState);
  useAccountsStore.getState = () => mockAccountsState;
  return {
    useAccountsStore,
    getDefaultAccountId: () => 'primary',
    useAccount: (id?: string) => mockAccountsState.accounts.find((a) => a.id === id),
  };
});
jest.mock('../store/useIncomeStore', () => {
  const useIncomeStore = (sel: (s: typeof mockIncomeState) => unknown) => sel(mockIncomeState);
  useIncomeStore.getState = () => mockIncomeState;
  return { useIncomeStore, deleteIncomeWithUndo: (id: string) => mockDeleteIncome(id) };
});

import { EntryComposer } from '../../app/add-expense';
import IncomeList from '../../app/income-list';
import IncomeDetail from '../../app/income/[id]';
import { FinanceFacts, ACCOUNTS_ROUTE, INCOME_LIST_ROUTE } from '../components/home/FinanceFacts';
import { IncomeVsSpentCard } from '../components/reports/IncomeVsSpentCard';
import { IncomeDetailSkeleton, IncomeListSkeleton } from '../components/skeleton/IncomeSkeletons';
import { HomeSkeleton, ReportsSkeleton } from '../components/skeleton/ScreenSkeletons';
import { dictionaries } from '../i18n';
import type { AccountItem } from '../lib/accountBalance';
import {
  cashflowBars,
  groupIncomesByDay,
  initialExpenseAccountId,
  lastUsedAccountId,
  monthKeyForOffset,
  parseEntryMode,
  shouldLinkExpense,
  usableOr,
} from '../lib/incomeForm';
import type { IncomeItem } from '../lib/incomeTotals';
import { useIncomeCategoriesStore } from '../store/useIncomeCategoriesStore';

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

afterEach(() => {
  act(() => {
    while (mounted.length) mounted.pop()!.unmount();
  });
});

function buttons(r: ReactTestRenderer): ReactTestInstance[] {
  return r.root.findAll(
    (n) =>
      typeof n.type !== 'string' &&
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityRole === 'button' || n.props.accessibilityRole === 'tab'),
  );
}

function byLabel(r: ReactTestRenderer, label: string | RegExp) {
  return buttons(r).find((n) =>
    typeof label === 'string'
      ? n.props.accessibilityLabel === label
      : label.test(String(n.props.accessibilityLabel)),
  );
}

function byId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function text(r: ReactTestRenderer): string {
  return JSON.stringify(r.toJSON());
}

const accounts = mockAccountsState.accounts as AccountItem[];

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockChip = undefined;
  mockIncomeState.incomes = [];
  mockAccountsState.links = new Map();
});

describe('income form helpers', () => {
  it('parses the entry mode', () => {
    expect(parseEntryMode('income')).toBe('income');
    expect(parseEntryMode('expense')).toBe('expense');
    expect(parseEntryMode(undefined)).toBe('expense');
    expect(parseEntryMode('nope')).toBe('expense');
  });

  it('picks the most recently used usable account, else the default', () => {
    expect(lastUsedAccountId(accounts, [], [])).toBe('primary');
    const incomes = [income('i1', { accountId: 'savings', createdAt: 10 })] as IncomeItem[];
    expect(lastUsedAccountId(accounts, incomes, [])).toBe('savings');
    const links = [{ expenseId: 'e', accountId: 'primary', createdAt: 20 }];
    expect(lastUsedAccountId(accounts, incomes, links)).toBe('primary');
    const archived = [account('primary'), account('savings', { archived: true })] as AccountItem[];
    expect(lastUsedAccountId(archived, incomes, [])).toBe('primary');
    const deleted = [income('i2', { accountId: 'savings', createdAt: 99, deletedAt: 1 })];
    expect(lastUsedAccountId(accounts, deleted as IncomeItem[], links)).toBe('primary');
  });

  it('keeps a requested account only when it is usable', () => {
    expect(usableOr(accounts, 'savings', 'primary')).toBe('savings');
    expect(usableOr(accounts, 'ghost', 'primary')).toBe('primary');
    expect(usableOr(accounts, undefined, 'primary')).toBe('primary');
  });

  it('reads the linked account of an expense, defaulting when unlinked', () => {
    const links = new Map([['e1', { expenseId: 'e1', accountId: 'savings', createdAt: 1 }]]);
    expect(initialExpenseAccountId('e1', accounts, links, 'primary')).toBe('savings');
    expect(initialExpenseAccountId('e2', accounts, links, 'primary')).toBe('primary');
    expect(initialExpenseAccountId(undefined, accounts, links, 'primary')).toBe('primary');
  });

  it('links new expenses always and edited ones only when the account changed', () => {
    expect(shouldLinkExpense(false, 'primary', 'primary')).toBe(true);
    expect(shouldLinkExpense(true, 'primary', 'primary')).toBe(false);
    expect(shouldLinkExpense(true, 'savings', 'primary')).toBe(true);
    expect(shouldLinkExpense(false, undefined, 'primary')).toBe(false);
  });

  it('builds month keys across year boundaries', () => {
    const now = new Date(2026, 0, 15);
    expect(monthKeyForOffset(0, now)).toBe('2026-01');
    expect(monthKeyForOffset(1, now)).toBe('2025-12');
    expect(monthKeyForOffset(13, now)).toBe('2024-12');
  });

  it('groups live incomes by day, newest first, with day totals', () => {
    const list = [
      income('a', { occurredAt: T0 }),
      income('b', { occurredAt: T0 + 1000, amount: 100 }),
      income('c', { occurredAt: T0 - DAY, amount: 300 }),
      income('d', { occurredAt: T0, deletedAt: 5 }),
    ] as IncomeItem[];
    const groups = groupIncomesByDay(list);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([['b', 'a'], ['c']]);
    expect(groups[0].total).toBe(500100);
    expect(groups[1].total).toBe(300);
  });

  it('scales the cashflow bars to the larger side and computes net', () => {
    expect(cashflowBars(1000, 500)).toEqual({ incomeShare: 1, spentShare: 0.5, net: 500 });
    expect(cashflowBars(250, 1000)).toEqual({ incomeShare: 0.25, spentShare: 1, net: -750 });
    expect(cashflowBars(0, 0)).toEqual({ incomeShare: 0, spentShare: 0, net: 0 });
  });
});

describe('Add composer: expense and income', () => {
  const save = (r: ReactTestRenderer) => byLabel(r, /^Save/)!;

  it('saving a new expense writes the account link for the chosen account', async () => {
    mockParams = { amount: '250' };
    const r = render(createElement(EntryComposer));
    expect(mockChip?.value).toBe('primary');
    act(() => mockChip!.onChange('savings'));
    await act(async () => {
      await save(r).props.onPress();
    });
    expect(mockAddExpense).toHaveBeenCalledWith(expect.objectContaining({ amount: -25000 }));
    expect(mockSetExpenseAccount).toHaveBeenCalledWith('new-expense', 'savings');
    expect(mockAddIncome).not.toHaveBeenCalled();
  });

  it('defaults to the last used account', () => {
    mockIncomeState.incomes = [income('i1', { accountId: 'savings', createdAt: 50 })];
    render(createElement(EntryComposer));
    expect(mockChip?.value).toBe('savings');
  });

  it('editing an expense without changing its account leaves the link alone', async () => {
    mockParams = { id: 'x1' };
    const r = render(createElement(EntryComposer));
    expect(byLabel(r, 'Income')).toBeUndefined();
    await act(async () => {
      await save(r).props.onPress();
    });
    expect(mockUpdateExpense).toHaveBeenCalledWith(
      'x1',
      expect.objectContaining({ amount: -120000 }),
    );
    expect(mockSetExpenseAccount).not.toHaveBeenCalled();
  });

  it('editing an expense and moving it to another account relinks it', async () => {
    mockParams = { id: 'x1' };
    const r = render(createElement(EntryComposer));
    act(() => mockChip!.onChange('savings'));
    await act(async () => {
      await save(r).props.onPress();
    });
    expect(mockSetExpenseAccount).toHaveBeenCalledWith('x1', 'savings');
  });

  it('the Income tab saves a positive income with account and category', async () => {
    mockParams = { amount: '1500' };
    const r = render(createElement(EntryComposer));
    const tab = byLabel(r, 'Income')!;
    expect(tab.props.accessibilityRole).toBe('tab');
    await act(async () => tab.props.onPress());
    expect(text(r)).toContain('Add income');
    expect(byLabel(r, 'Scan a receipt instead')).toBeUndefined();
    const business = byLabel(r, 'Business income category')!;
    await act(async () => business.props.onPress());
    await act(async () => {
      await save(r).props.onPress();
    });
    expect(mockAddIncome).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'primary',
        amount: 150000,
        category: 'Business',
        source: 'manual',
      }),
    );
    expect(mockAddExpense).not.toHaveBeenCalled();
    expect(mockSetExpenseAccount).not.toHaveBeenCalled();
  });

  it('edits an existing income, including its account', async () => {
    mockIncomeState.incomes = [income('i1', { note: 'Dec pay' })];
    mockParams = { id: 'i1' };
    const r = render(createElement(EntryComposer, { initialMode: 'income' }));
    expect(text(r)).toContain('Edit income');
    expect(byLabel(r, 'Expense')).toBeUndefined();
    expect(mockChip?.value).toBe('primary');
    act(() => mockChip!.onChange('savings'));
    await act(async () => {
      await save(r).props.onPress();
    });
    expect(mockUpdateIncome).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({
        accountId: 'savings',
        amount: 500000,
        category: 'Salary',
        note: 'Dec pay',
      }),
    );
  });

  it('adds a custom income category from the New tile', async () => {
    mockParams = { mode: 'income', amount: '10' };
    const r = render(createElement(EntryComposer));
    await act(async () => byLabel(r, 'Add an income category')!.props.onPress());
    const field = r.root.findAll(
      (n) => n.props.label === 'Category name' && typeof n.props.onChangeText === 'function',
    )[0];
    await act(async () => field.props.onChangeText('Freelance'));
    await act(async () => byLabel(r, 'Add category')!.props.onPress());
    expect(useIncomeCategoriesStore.getState().customs.map((c) => c.name)).toContain('Freelance');
    await act(async () => {
      await save(r).props.onPress();
    });
    expect(mockAddIncome).toHaveBeenCalledWith(expect.objectContaining({ category: 'Freelance' }));
  });
});

describe('Home finance tiles', () => {
  it('Earned opens the income list and Available opens Accounts', () => {
    const r = render(
      createElement(FinanceFacts, {
        earned: 500000,
        available: 1234500,
        onOpenEarned: () => mockPush(INCOME_LIST_ROUTE),
        onOpenAvailable: () => mockPush(ACCOUNTS_ROUTE),
      }),
    );
    const out = text(r);
    expect(out).toContain('Earned');
    expect(out).toContain('Available');
    act(() => byLabel(r, /^Earned/)!.props.onPress());
    act(() => byLabel(r, /^Available/)!.props.onPress());
    expect(mockPush).toHaveBeenNthCalledWith(1, '/income-list');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/accounts');
  });

  it('Home skeleton has the spend tiles and the finance tiles', () => {
    const r = render(createElement(HomeSkeleton));
    expect(byId(r, 'skeleton-home-facts')[0].props.children).toHaveLength(2);
    expect(byId(r, 'skeleton-home-finance')[0].props.children).toHaveLength(2);
  });
});

describe('Income vs Spent card', () => {
  it('draws proportional bars and a signed net', () => {
    const r = render(createElement(IncomeVsSpentCard, { income: 100000, spent: 40000 }));
    const width = (id: string) => StyleSheet.flatten(byId(r, id)[0].props.style).width;
    expect(width('income-vs-spent-income-bar')).toBe('100%');
    expect(width('income-vs-spent-spent-bar')).toBe('40%');
    expect(text(r)).toContain('Income vs Spent');
    const net = r.root.findAll((n) => n.props.testID === 'income-vs-spent-net')[0];
    expect(JSON.stringify(net.props.children)).toMatch(/^"\+/);
  });

  it('shows a negative net when spending is higher', () => {
    const r = render(createElement(IncomeVsSpentCard, { income: 0, spent: 40000 }));
    const net = r.root.findAll((n) => n.props.testID === 'income-vs-spent-net')[0];
    expect(String(net.props.children)).toMatch(/^−/);
  });

  it('Reports skeleton reserves the cashflow card', () => {
    const r = render(createElement(ReportsSkeleton));
    expect(byId(r, 'skeleton-reports-cashflow')).toHaveLength(1);
  });
});

describe('Income list screen', () => {
  it('shows an Add income empty state when there is no income', () => {
    const r = render(createElement(IncomeList));
    expect(text(r)).toContain('No income yet');
    act(() => byLabel(r, 'Add income')!.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/add-income');
  });

  it('lists this month grouped by day with a total, and long-press deletes with undo', async () => {
    const now = Date.now();
    mockIncomeState.incomes = [
      income('a', { occurredAt: now, amount: 300000, note: 'Pay' }),
      income('b', { occurredAt: now - 1, amount: 200000, accountId: 'savings' }),
    ];
    const r = render(createElement(IncomeList));
    expect(byId(r, 'income-list-summary')).toHaveLength(1);
    expect(
      r.root.findAll((n) => n.props.testID === 'income-day' && typeof n.type === 'string'),
    ).toHaveLength(1);
    const row = r.root.findAll(
      (n) => n.props.testID === 'income-row-a' && typeof n.type !== 'string',
    )[0];
    expect(row.props.accountName).toBe('Primary');
    act(() => row.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/income/a');
    await act(async () => row.props.onLongPress());
    expect(mockDeleteIncome).toHaveBeenCalledWith('a');
  });

  it('skeletons are busy progressbars matching the list and detail', () => {
    const list = render(createElement(IncomeListSkeleton));
    expect(byId(list, 'skeleton-income-list')[0].props.accessibilityRole).toBe('progressbar');
    expect(byId(list, 'skeleton-income-summary')).toHaveLength(1);
    expect(byId(list, 'skeleton-income-row').length).toBeGreaterThanOrEqual(4);
    const detail = render(createElement(IncomeDetailSkeleton));
    expect(byId(detail, 'skeleton-income-detail')).toHaveLength(1);
    expect(byId(detail, 'skeleton-income-detail-summary')).toHaveLength(1);
  });
});

describe('Income detail screen', () => {
  it('shows the account and deletes with undo then goes back', async () => {
    mockIncomeState.incomes = [income('i1', { accountId: 'savings' })];
    mockParams = { id: 'i1' };
    const r = render(createElement(IncomeDetail));
    expect(byId(r, 'income-summary')).toHaveLength(1);
    expect(text(r)).toContain('Savings');
    act(() => byLabel(r, 'Edit income')!.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/add-income', params: { id: 'i1' } });
    await act(async () => {
      await byLabel(r, 'Move to bin')!.props.onPress();
    });
    expect(mockDeleteIncome).toHaveBeenCalledWith('i1');
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows the skeleton until income has loaded', () => {
    mockParams = { id: 'missing' };
    mockIncomeState.hydrated = false;
    const r = render(createElement(IncomeDetail));
    expect(byId(r, 'skeleton-income-detail')).toHaveLength(1);
    mockIncomeState.hydrated = true;
  });
});

describe('income locale', () => {
  it('en and ur income keys match', () => {
    const en = Object.keys(dictionaries.en).filter((k) => k.startsWith('income.'));
    const ur = Object.keys(dictionaries.ur).filter((k) => k.startsWith('income.'));
    expect(en.length).toBeGreaterThan(30);
    expect([...ur].sort()).toEqual([...en].sort());
    for (const k of en) expect(dictionaries.ur[k]).toBeTruthy();
  });
});
