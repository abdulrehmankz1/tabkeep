import { createElement } from 'react';
import { Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: unknown) => mockSafePush(href),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));
jest.mock('../components/ShareCapture', () => ({
  ShareCaptureHost: () => null,
  useShareCapture: () => ({
    cardRef: { current: null },
    mounted: false,
    onLayout: jest.fn(),
    capture: jest.fn(),
  }),
}));
jest.mock('../components/ExpenseShareCard', () => ({ ExpenseShareCard: () => null }));
jest.mock('../lib/expenseReceiptPdf', () => ({ shareExpensePdf: jest.fn() }));
jest.mock('../lib/shareFile', () => ({ shareImageFile: jest.fn(), showShareError: jest.fn() }));

import { EntryComposer } from '../../app/add-expense';
import ExpenseDetail from '../../app/expense/[id]';
import { AccountPickerChip } from '../components/accounts';
import { findLinkedExpense } from '../components/people/linkedExpense';
import { PersonTimeline } from '../components/people/PersonTimeline';
import { groupEntriesByMonth } from '../components/people/personStats';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { t } from '../i18n';
import { personPayerRef } from '../lib/expensePayer';
import { formatAmount } from '../lib/money';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { usePeopleStore } from '../store/usePeopleStore';

const AT = new Date(2026, 0, 5, 13).getTime();
const mockAddExpense = jest.fn();
const mockUpdateExpense = jest.fn();
const mockSetExpenseAccount = jest.fn();
const mockAddIncome = jest.fn();
const mockMoveToBin = jest.fn();
const mockDeleteEntry = jest.fn();

function entry(id: string, over: Partial<PersonEntry> = {}): PersonEntry {
  return {
    id,
    amount: 50_000,
    direction: 'received',
    note: id,
    date: '2026-01-05',
    time: '1:00 PM',
    occurredAt: AT,
    ...over,
  };
}

function person(id: string, name: string, over: Partial<MockPerson> = {}): MockPerson {
  return { id, name, entries: [], ...over } as MockPerson;
}

function account(id: string, name: string, isDefault = false) {
  return {
    id,
    name,
    kind: 'cash',
    icon: 'wallet',
    color: '#9DD08A',
    openingBalance: 0,
    balanceStartAt: 0,
    isDefault,
    archived: false,
    sortOrder: 0,
    createdAt: 0,
  };
}

function seed(people: MockPerson[], payerRef?: string) {
  useAccountsStore.setState({
    accounts: [account('cash', 'Cash', true), account('bank', 'Bank')],
    transfers: [],
    links: new Map(
      payerRef ? [['x1', { expenseId: 'x1', accountId: payerRef, createdAt: 1 }]] : [],
    ),
    hydrated: true,
    setExpenseAccount: mockSetExpenseAccount,
  } as never);
  useExpensesStore.setState({
    expenses: [
      {
        id: 'x1',
        note: 'Lunch',
        amount: -50_000,
        category: 'Food',
        date: '2026-01-05',
        time: '1:00 PM',
        source: 'manual',
        occurredAt: AT,
      },
    ],
    addExpense: mockAddExpense,
    updateExpense: mockUpdateExpense,
    moveToBin: mockMoveToBin,
  } as never);
  useIncomeStore.setState({ incomes: [], addIncome: mockAddIncome } as never);
  usePeopleStore.setState({ people, hydrated: true, deleteEntry: mockDeleteEntry });
}

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));

const byTestId = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');

function pressWhere(r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!node) throw new Error('No matching pressable');
  return act(async () => {
    await node.props.onPress();
  });
}

const pressId = (r: ReactTestRenderer, id: string) => pressWhere(r, (n) => n.props.testID === id);
const pressLabel = (r: ReactTestRenderer, label: string | RegExp) =>
  pressWhere(r, (n) =>
    typeof label === 'string'
      ? n.props.accessibilityLabel === label
      : label.test(String(n.props.accessibilityLabel)),
  );
const pickPayer = async (r: ReactTestRenderer, optionId: string) => {
  await pressId(r, 'account-picker-chip');
  await pressId(r, optionId);
};
const save = (r: ReactTestRenderer) => pressLabel(r, /^Save/);
const chipLabel = (r: ReactTestRenderer) =>
  byTestId(r, 'account-picker-chip')[0].props.accessibilityLabel;

const AREESH = person('p1', 'Areesh', { entries: [entry('e1', { occurredAt: AT - 1000 })] });
const BILAL = person('p2', 'Bilal', { entries: [entry('e2', { occurredAt: AT })] });
const GONE = person('p3', 'Gone', { deletedAt: 5 });

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockAddExpense.mockResolvedValue('new');
  mockUpdateExpense.mockResolvedValue(undefined);
  mockSetExpenseAccount.mockResolvedValue(undefined);
  mockAddIncome.mockResolvedValue('inc');
  mockMoveToBin.mockResolvedValue(undefined);
  mockDeleteEntry.mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
});

describe('payer picker in Add expense', () => {
  it('lists live people by recent activity and marks the selected one', async () => {
    seed([AREESH, BILAL, GONE]);
    const r = render(createElement(EntryComposer));
    await pressId(r, 'account-picker-chip');
    const rows = () =>
      r.root.findAll(
        (n) => typeof n.type === 'string' && /^payer-person-/.test(String(n.props.testID)),
      );
    expect(rows().map((n) => n.props.testID)).toEqual(['payer-person-p2', 'payer-person-p1']);
    expect(rows()[0].props.accessibilityLabel).toContain(formatAmount(50_000));
    await pressId(r, 'payer-person-p1');
    expect(rows()).toHaveLength(0);
    await pressId(r, 'account-picker-chip');
    expect(rows().map((n) => n.props.accessibilityState.selected)).toEqual([false, true]);
    expect(byTestId(r, 'account-option-cash')[0].props.accessibilityState.selected).toBe(false);
  });

  it('shows no people section without live people', async () => {
    seed([GONE]);
    const r = render(createElement(EntryComposer));
    await pressId(r, 'account-picker-chip');
    expect(byTestId(r, 'account-option-cash')).toHaveLength(1);
    expect(byTestId(r, 'payer-people')).toHaveLength(0);
  });

  it('the plain account picker never offers people', async () => {
    seed([AREESH]);
    const r = render(
      createElement(AccountPickerChip, { value: 'cash', onChange: () => undefined }),
    );
    await pressId(r, 'account-picker-chip');
    expect(byTestId(r, 'account-option-cash')).toHaveLength(1);
    expect(byTestId(r, 'payer-people')).toHaveLength(0);
  });

  it('saves the chosen person as the payer and says what you will owe', async () => {
    seed([AREESH]);
    mockParams = { amount: '500' };
    const r = render(createElement(EntryComposer));
    expect(byTestId(r, 'payer-debt-note')).toHaveLength(0);
    await pickPayer(r, 'payer-person-p1');
    expect(chipLabel(r)).toBe(t('expenses.payer.a11y', { name: 'Areesh' }));
    expect(texts(r)).toContain(
      t('expenses.payer.youWillOwe', { name: 'Areesh', amount: formatAmount(50_000) }),
    );
    await save(r);
    expect(mockSetExpenseAccount).toHaveBeenCalledTimes(1);
    expect(mockSetExpenseAccount).toHaveBeenCalledWith('new', personPayerRef('p1'));
  });

  it('picking an account clears the person', async () => {
    seed([AREESH]);
    mockParams = { amount: '500' };
    const r = render(createElement(EntryComposer));
    await pickPayer(r, 'payer-person-p1');
    await pickPayer(r, 'account-option-bank');
    expect(byTestId(r, 'payer-debt-note')).toHaveLength(0);
    await save(r);
    expect(mockSetExpenseAccount).toHaveBeenCalledWith('new', 'bank');
  });

  it('switching to income never carries the person over', async () => {
    seed([AREESH]);
    mockParams = { amount: '500' };
    const r = render(createElement(EntryComposer));
    await pickPayer(r, 'payer-person-p1');
    await pressLabel(r, t('income.mode.income'));
    expect(chipLabel(r)).toBe(t('accounts.picker.a11y', { name: 'Cash' }));
    expect(byTestId(r, 'payer-people')).toHaveLength(0);
    expect(byTestId(r, 'payer-debt-note')).toHaveLength(0);
    await save(r);
    expect(mockAddIncome).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'cash' }));
  });
});

describe('editing a person-paid expense', () => {
  it.each([
    ['live', AREESH, 'Areesh'],
    ['binned', { ...AREESH, deletedAt: 5 }, 'Areesh'],
    ['permanently deleted', BILAL, t('expenses.payer.deleted')],
  ])('preselects a %s person and leaves the payer alone', async (_state, who, name) => {
    seed([who], personPayerRef('p1'));
    mockParams = { id: 'x1' };
    const r = render(createElement(EntryComposer));
    expect(chipLabel(r)).toBe(t('expenses.payer.a11y', { name }));
    await save(r);
    expect(mockUpdateExpense).toHaveBeenCalledTimes(1);
    expect(mockSetExpenseAccount).not.toHaveBeenCalled();
  });

  it('moving it to the default account rewrites the payer', async () => {
    seed([AREESH], personPayerRef('p1'));
    mockParams = { id: 'x1' };
    const r = render(createElement(EntryComposer));
    await pickPayer(r, 'account-option-cash');
    await save(r);
    expect(mockSetExpenseAccount).toHaveBeenCalledWith('x1', 'cash');
  });

  it('moving it to another person rewrites the payer', async () => {
    seed([AREESH, BILAL], personPayerRef('p1'));
    mockParams = { id: 'x1' };
    const r = render(createElement(EntryComposer));
    await pickPayer(r, 'payer-person-p2');
    await save(r);
    expect(mockSetExpenseAccount).toHaveBeenCalledWith('x1', personPayerRef('p2'));
  });
});

describe('expense detail payer row', () => {
  it('shows who paid instead of the account', () => {
    seed([AREESH], personPayerRef('p1'));
    mockParams = { id: 'x1' };
    const r = render(createElement(ExpenseDetail));
    expect(byTestId(r, 'expense-detail-payer').length).toBeGreaterThan(0);
    expect(texts(r)).toContain('Areesh');
    expect(byTestId(r, 'expense-detail-account')).toHaveLength(0);
  });

  it('keeps the account row when an account paid', () => {
    seed([AREESH], 'bank');
    mockParams = { id: 'x1' };
    const r = render(createElement(ExpenseDetail));
    expect(byTestId(r, 'expense-detail-payer')).toHaveLength(0);
    expect(byTestId(r, 'expense-detail-account').length).toBeGreaterThan(0);
    expect(texts(r)).toContain('Bank');
  });
});

describe('linked entries on the person timeline', () => {
  function timeline(entries: PersonEntry[]) {
    return render(
      createElement(PersonTimeline, {
        groups: groupEntriesByMonth(entries, 'en'),
        personId: 'p1',
        todayKey: '2026-01-06',
      }),
    );
  }
  const openRow = (r: ReactTestRenderer) =>
    pressWhere(r, (n) => n.props.accessibilityHint === t('people.entry.openA11y'));
  const option = (r: ReactTestRenderer, title: string) => pressLabel(r, new RegExp(`^${title}`));

  it('edits the expense, not the entry', async () => {
    seed([AREESH], personPayerRef('p1'));
    const r = timeline([entry('x1')]);
    await openRow(r);
    await option(r, t('people.entry.editExpense'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-expense?id=x1');
  });

  it('bins the expense, not the entry', async () => {
    seed([AREESH], personPayerRef('p1'));
    const show = jest.spyOn(useDialogStore.getState(), 'show').mockImplementation(() => undefined);
    const r = timeline([entry('x1')]);
    await openRow(r);
    await option(r, t('people.entry.deleteExpense'));
    expect(show.mock.calls[0][0].title).toBe(t('expenses.moveToBin.title'));
    await act(async () => {
      await show.mock.calls[0][0].onConfirm?.();
    });
    expect(mockMoveToBin).toHaveBeenCalledWith('x1');
    expect(mockDeleteEntry).not.toHaveBeenCalled();
    show.mockRestore();
  });

  it('leaves ordinary entries as they were', async () => {
    seed([AREESH], personPayerRef('p1'));
    const show = jest.spyOn(useDialogStore.getState(), 'show').mockImplementation(() => undefined);
    const r = timeline([entry('e1')]);
    await openRow(r);
    await option(r, t('people.entry.edit'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-transaction?personId=p1&entryId=e1');
    await openRow(r);
    await option(r, t('people.entry.delete'));
    await act(async () => {
      await show.mock.calls[0][0].onConfirm?.();
    });
    expect(mockDeleteEntry).toHaveBeenCalledWith('p1', 'e1');
    expect(mockMoveToBin).not.toHaveBeenCalled();
    show.mockRestore();
  });

  it('links only a live expense paid by the same person', () => {
    const links = (ref: string) =>
      new Map([['x1', { expenseId: 'x1', accountId: ref, createdAt: 1 }]]);
    const expense = { id: 'x1', note: 'Lunch' };
    expect(findLinkedExpense('x1', 'p1', links('person:p1'), [expense])).toBe(expense);
    expect(findLinkedExpense('x1', 'p2', links('person:p1'), [expense])).toBeUndefined();
    expect(findLinkedExpense('x1', 'p1', links('cash'), [expense])).toBeUndefined();
    expect(
      findLinkedExpense('x1', 'p1', links('person:p1'), [{ ...expense, deletedAt: 1 }]),
    ).toBeUndefined();
    expect(findLinkedExpense('e1', 'p1', links('person:p1'), [expense])).toBeUndefined();
  });
});
