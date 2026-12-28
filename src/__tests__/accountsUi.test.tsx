import { createElement } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
const mockSafeBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: string) => mockSafePush(href),
  safeBack: () => mockSafeBack(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-calendars', () => ({
  Calendar: () => null,
  LocaleConfig: { locales: {} },
}));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/NumericKeypad', () => ({
  KEY_HEIGHT: 56,
  KEY_HEIGHT_COMPACT: 48,
  NumericKeypad: function NumericKeypad() {
    return null;
  },
}));

import AccountDetail from '../../app/account/[id]';
import Accounts from '../../app/accounts';
import AddAccount from '../../app/add-account';
import TransferScreen from '../../app/transfer';
import { AccountRow } from '../components/accounts/AccountRow';
import { AccountDetailSkeleton, AccountsSkeleton } from '../components/accounts/AccountSkeletons';
import { gridCellSize, APPEARANCE_COLUMNS } from '../components/accounts/AccountAppearancePicker';
import { openTransfer } from '../components/accounts/transferEntry';
import { dictionaries, t } from '../i18n';
import { accountActivity, groupActivityByDay, signedAmountLabel } from '../lib/accountActivity';
import type { AccountItem, TransferItem } from '../lib/accountBalance';
import {
  balanceStartFor,
  canRetireAccount,
  exceedsBalance,
  openingBalanceFrom,
  splitAccounts,
} from '../lib/accountForm';
import { ACCOUNT_ICONS } from '../lib/accountMeta';
import type { GoalEntryItem, GoalItem } from '../lib/goalProgress';
import type { IncomeItem } from '../lib/incomeTotals';
import { formatAmount } from '../lib/money';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { darkColors, lightColors, minTouchTarget, spacing } from '../theme';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

function iso(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function account(over: Partial<AccountItem> = {}): AccountItem {
  return {
    id: 'primary',
    name: 'Primary',
    kind: 'cash',
    icon: 'wallet',
    color: '#A9B0A8',
    openingBalance: 10_000,
    balanceStartAt: NOW - 30 * DAY,
    isDefault: true,
    archived: false,
    sortOrder: 0,
    createdAt: NOW - 30 * DAY,
    ...over,
  };
}

const savings = account({
  id: 'savings',
  name: 'Savings',
  kind: 'savings',
  icon: 'lock',
  color: '#E3B35E',
  openingBalance: 50_000,
  isDefault: false,
  sortOrder: 1,
});

function income(over: Partial<IncomeItem> = {}): IncomeItem {
  const occurredAt = over.occurredAt ?? NOW - 2 * DAY;
  return {
    id: 'i1',
    accountId: 'primary',
    amount: 20_000,
    category: 'Salary',
    date: iso(occurredAt),
    time: '9:00 AM',
    occurredAt,
    source: 'manual',
    createdAt: occurredAt,
    ...over,
  } as IncomeItem;
}

function transfer(over: Partial<TransferItem> = {}): TransferItem {
  const occurredAt = over.occurredAt ?? NOW - DAY;
  return {
    id: 't1',
    fromAccountId: 'primary',
    toAccountId: 'savings',
    amount: 5_000,
    date: iso(occurredAt),
    time: '10:00 AM',
    occurredAt,
    createdAt: occurredAt,
    ...over,
  };
}

const goal: GoalItem = {
  id: 'g1',
  name: 'Bike',
  icon: 'car',
  color: '#8FB3E0',
  targetAmount: 100_000,
  status: 'active',
  createdAt: NOW - 10 * DAY,
};

function goalEntry(over: Partial<GoalEntryItem> = {}): GoalEntryItem {
  const occurredAt = over.occurredAt ?? NOW - DAY;
  return {
    id: 'ge1',
    goalId: 'g1',
    accountId: 'primary',
    kind: 'deposit',
    amount: 2_000,
    date: iso(occurredAt),
    time: '11:00 AM',
    occurredAt,
    createdAt: occurredAt,
    ...over,
  };
}

const expense = {
  id: 'x1',
  note: 'Lunch',
  time: '1:00 PM',
  dateGroup: '',
  date: iso(NOW - DAY),
  occurredAt: NOW - DAY + 1000,
  amount: -3_000,
  color: '#fff',
  icon: 'utensils' as const,
  category: 'Food',
};

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

function byTestId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
}

function pressable(r: ReactTestRenderer, label: string): ReactTestInstance {
  return r.root.find(
    (n: ReactTestInstance) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
}

function press(r: ReactTestRenderer, label: string) {
  const node = pressable(r, label);
  act(() => {
    node.props.onPress();
  });
}

function seed(accounts: AccountItem[] = [account(), savings]) {
  useAccountsStore.setState({
    accounts,
    transfers: [transfer()],
    links: new Map(),
    hydrated: true,
  });
  useIncomeStore.setState({ incomes: [income()] });
  useGoalsStore.setState({ goals: [goal], entries: [goalEntry()] });
  useExpensesStore.setState({ expenses: [expense] } as never);
}

beforeEach(() => {
  mockSafePush.mockClear();
  mockSafeBack.mockClear();
  mockParams = {};
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('account form helpers', () => {
  it('reads an empty or zero opening balance as 0 and rejects broken maths', () => {
    expect(openingBalanceFrom('')).toEqual({ ok: true, paisas: 0 });
    expect(openingBalanceFrom('0')).toEqual({ ok: true, paisas: 0 });
    expect(openingBalanceFrom('1500')).toEqual({ ok: true, paisas: 150_000 });
    expect(openingBalanceFrom('1000+250.5')).toEqual({ ok: true, paisas: 125_050 });
    expect(openingBalanceFrom('5÷0').ok).toBe(false);
  });

  it('counts from now for today and from midnight for an earlier day', () => {
    const now = new Date(NOW);
    expect(balanceStartFor(new Date(NOW - 3 * 3600_000), now)).toBe(NOW);
    expect(balanceStartFor(new Date(NOW + DAY), now)).toBe(NOW);
    const earlier = new Date(NOW - 5 * DAY);
    expect(balanceStartFor(earlier, now)).toBe(
      new Date(earlier.getFullYear(), earlier.getMonth(), earlier.getDate()).getTime(),
    );
  });

  it('never lets the last usable account be archived or deleted', () => {
    const only = account();
    expect(canRetireAccount(only, [only])).toBe(false);
    expect(canRetireAccount(only, [only, savings])).toBe(true);
    expect(canRetireAccount(only, [only, { ...savings, archived: true }])).toBe(false);
    expect(canRetireAccount(only, [only, { ...savings, deletedAt: NOW }])).toBe(false);
    const archived = { ...savings, archived: true };
    expect(canRetireAccount(archived, [only, archived])).toBe(true);
  });

  it('warns only when a transfer is above the source balance', () => {
    expect(exceedsBalance(5_000, 4_999)).toBe(true);
    expect(exceedsBalance(5_000, 5_000)).toBe(false);
    expect(exceedsBalance(1, -10)).toBe(true);
    expect(exceedsBalance(0, -10)).toBe(false);
  });

  it('splits live accounts into active and archived and drops the bin', () => {
    const list = [account(), { ...savings, archived: true }, account({ id: 'x', deletedAt: NOW })];
    const { active, archived } = splitAccounts(list);
    expect(active.map((a) => a.id)).toEqual(['primary']);
    expect(archived.map((a) => a.id)).toEqual(['savings']);
  });
});

describe('account activity', () => {
  const inputs = () => ({
    accounts: [account(), savings],
    incomes: [income()],
    expenses: [expense],
    links: new Map(),
    transfers: [transfer()],
    goals: [goal],
    goalEntries: [goalEntry()],
  });

  it('combines expenses, income, transfers and goal entries with signed amounts', () => {
    const list = accountActivity('primary', inputs());
    const byKind = Object.fromEntries(list.map((e) => [e.kind, e]));
    expect(byKind.expense.amount).toBe(-3_000);
    expect(byKind.expense.expense?.note).toBe('Lunch');
    expect(byKind.income.amount).toBe(20_000);
    expect(byKind.transferOut.amount).toBe(-5_000);
    expect(byKind.transferOut.otherAccountId).toBe('savings');
    expect(byKind.goalDeposit.amount).toBe(-2_000);
    expect(byKind.goalDeposit.goal?.name).toBe('Bike');
    const other = accountActivity('savings', inputs());
    expect(other.map((e) => e.kind)).toEqual(['transferIn']);
    expect(other[0].otherAccountId).toBe('primary');
  });

  it('groups by local day, newest first, with a net per day', () => {
    const days = groupActivityByDay(accountActivity('primary', inputs()));
    expect(days.map((d) => d.key)).toEqual([iso(NOW - DAY), iso(NOW - 2 * DAY)]);
    expect(days[0].net).toBe(-3_000 - 5_000 - 2_000);
    expect(days[1].net).toBe(20_000);
  });

  it('labels amounts with a sign', () => {
    const fmt = (p: number) => `Rs ${p}`;
    expect(signedAmountLabel(500, fmt)).toBe('+ Rs 500');
    expect(signedAmountLabel(-500, fmt)).toBe('− Rs 500');
    expect(signedAmountLabel(0, fmt)).toBe('Rs 0');
  });
});

describe('accounts locale', () => {
  it('has the same accounts keys in English and Roman Urdu', () => {
    const keys = (lang: 'en' | 'ur') =>
      Object.keys(dictionaries[lang])
        .filter((k) => k.startsWith('accounts.'))
        .sort();
    expect(keys('ur')).toEqual(keys('en'));
    expect(keys('en').length).toBeGreaterThan(80);
  });
});

describe('account UI pieces', () => {
  it('skeletons are busy progressbars that mirror the screens', () => {
    const list = render(createElement(AccountsSkeleton));
    const root = byTestId(list, 'skeleton-accounts');
    expect(root).toHaveLength(1);
    expect(root[0].props.accessibilityRole).toBe('progressbar');
    expect(byTestId(list, 'skeleton-accounts-summary')).toHaveLength(1);
    expect(byTestId(list, 'skeleton-accounts-actions')[0].props.children).toHaveLength(2);
    expect(byTestId(list, 'skeleton-accounts-row')).toHaveLength(3);
    const detail = render(createElement(AccountDetailSkeleton));
    expect(byTestId(detail, 'skeleton-account')).toHaveLength(1);
    expect(byTestId(detail, 'skeleton-account-row')).toHaveLength(4);
  });

  it('a row shows the Default pill and paints negative balances red', () => {
    const r = render(
      createElement(AccountRow, { account: account(), balance: -2_500, onPress: () => undefined }),
    );
    expect(byTestId(r, 'account-default-primary')).toHaveLength(1);
    const amount = byTestId(r, 'account-balance-primary')[0];
    expect([darkColors.moneyOut, lightColors.moneyOut]).toContain(
      StyleSheet.flatten(amount.props.style).color,
    );
    expect(amount.props.children).toBe(formatAmount(-2_500));
    const plain = render(
      createElement(AccountRow, { account: savings, balance: 100, onPress: () => undefined }),
    );
    expect(byTestId(plain, 'account-default-savings')).toHaveLength(0);
  });

  it('icon and colour cells fill the full row width', () => {
    const width = 335;
    const cell = gridCellSize(width);
    expect(cell).toBeGreaterThanOrEqual(minTouchTarget);
    expect(cell * APPEARANCE_COLUMNS + spacing.sm * (APPEARANCE_COLUMNS - 1)).toBeLessThanOrEqual(
      width,
    );
    expect(ACCOUNT_ICONS.length).toBeGreaterThanOrEqual(APPEARANCE_COLUMNS);
  });

  it('asks for a second account before opening a transfer', () => {
    seed([account()]);
    const show = jest.spyOn(useDialogStore.getState(), 'show');
    expect(openTransfer()).toBe(false);
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title: t('accounts.needTwo.title') }),
    );
    show.mockRestore();
    seed();
    expect(openTransfer('primary')).toBe(true);
    expect(mockSafePush).toHaveBeenCalledWith('/transfer?from=primary');
  });
});

describe('accounts screens', () => {
  it('Accounts lists totals, rows, actions and a collapsed archived section', () => {
    seed([
      account(),
      savings,
      account({ id: 'old', name: 'Old', archived: true, isDefault: false }),
    ]);
    const r = render(createElement(Accounts));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    const shown = texts(r);
    expect(shown).toContain(t('accounts.list.totalAvailable'));
    expect(shown).toContain(t('accounts.list.netWorthStat'));
    expect(byTestId(r, 'account-row-primary')).toHaveLength(1);
    expect(byTestId(r, 'account-row-savings')).toHaveLength(1);
    expect(byTestId(r, 'account-row-old')).toHaveLength(0);
    press(r, t('accounts.list.showArchived'));
    expect(byTestId(r, 'account-row-old')).toHaveLength(1);
    press(r, t('accounts.list.add'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-account');
  });

  it('Account detail shows balance, opening, start date and grouped activity', () => {
    seed();
    mockParams = { id: 'primary' };
    const r = render(createElement(AccountDetail));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    const shown = texts(r);
    expect(shown).toContain(t('accounts.detail.balance'));
    expect(shown).toContain(t('accounts.detail.opening'));
    expect(byTestId(r, 'account-activity')).toHaveLength(1);
    expect(shown).toContain(t('accounts.activity.transferOut', { name: 'Savings' }));
    expect(shown).toContain(t('accounts.activity.goalDeposit', { name: 'Bike' }));
    expect(shown).toContain('Lunch');
    press(r, t('accounts.detail.edit'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-account?id=primary');
  });

  it('Account detail explains instead of deleting the last account', () => {
    seed([account()]);
    mockParams = { id: 'primary' };
    const r = render(createElement(AccountDetail));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    const show = jest.spyOn(useDialogStore.getState(), 'show');
    const moveToBin = jest.spyOn(useAccountsStore.getState(), 'moveToBin');
    press(r, t('accounts.detail.more'));
    press(r, `${t('accounts.detail.delete')}. ${t('accounts.detail.deleteBody')}`);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title: t('accounts.detail.lastTitle') }),
    );
    expect(moveToBin).not.toHaveBeenCalled();
    show.mockRestore();
    moveToBin.mockRestore();
  });

  it('Add account keeps the hint, kind chips and blocks an empty name', () => {
    seed();
    const r = render(createElement(AddAccount));
    const shown = texts(r);
    expect(shown).toContain(t('accounts.form.openingHint'));
    for (const k of ['cash', 'bank', 'wallet', 'savings', 'other'])
      expect(byTestId(r, `account-kind-${k}`).length).toBeGreaterThan(0);
    const add = jest.spyOn(useAccountsStore.getState(), 'addAccount');
    press(r, t('accounts.form.save'));
    expect(add).not.toHaveBeenCalled();
    expect(texts(r)).toContain(t('accounts.form.error.empty'));
    add.mockRestore();
  });

  it('Transfer picks two different accounts and warns above the balance', () => {
    seed();
    mockParams = { from: 'primary' };
    const r = render(createElement(TransferScreen));
    expect(byTestId(r, 'transfer-same')).toHaveLength(0);
    press(r, t('accounts.transferForm.swap'));
    expect(byTestId(r, 'transfer-same')).toHaveLength(0);
  });

  it('Transfer edit warns when the amount is above the source balance', () => {
    seed();
    useAccountsStore.setState({ transfers: [transfer({ amount: 999_999 })] });
    mockParams = { id: 't1' };
    const r = render(createElement(TransferScreen));
    expect(byTestId(r, 'transfer-warning')).toHaveLength(1);
    expect(texts(r)).toContain(t('accounts.transferForm.saveChanges'));
  });
});
