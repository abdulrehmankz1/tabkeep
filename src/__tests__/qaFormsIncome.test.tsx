import { createElement } from 'react';
import { Keyboard, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
const mockSafeBack = jest.fn();
const mockSafeReplace = jest.fn();
let mockParams: Record<string, string> = {};
let mockDateSheet: { onSelect: (d: Date) => void; visible: boolean } | null = null;

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: unknown) => mockSafePush(href),
  safeBack: () => mockSafeBack(),
  safeReplace: (href: unknown) => mockSafeReplace(href),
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
jest.mock('react-native-calendars', () => ({
  Calendar: () => null,
  LocaleConfig: { locales: {} },
}));
jest.mock('../components/DatePickerSheet', () => ({
  DatePickerSheet: (p: { onSelect: (d: Date) => void; visible: boolean }) => {
    mockDateSheet = p;
    return null;
  },
}));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));

import { EntryComposer } from '../../app/add-expense';
import AddIncome from '../../app/add-income';
import IncomeList from '../../app/income-list';
import IncomeDetail from '../../app/income/[id]';
import { IncomeCategorySheet } from '../components/income/IncomeCategoryTiles';
import { t } from '../i18n';
import type { AccountItem } from '../lib/accountBalance';
import type { IncomeItem } from '../lib/incomeTotals';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useIncomeCategoriesStore } from '../store/useIncomeCategoriesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

function account(id: string, over: Partial<AccountItem> = {}): AccountItem {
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
    ...over,
  };
}

function income(over: Partial<IncomeItem> = {}): IncomeItem {
  return {
    id: 'i1',
    accountId: 'savings',
    amount: 250_075,
    category: 'Salary',
    note: 'June pay',
    date: '2026-06-10',
    time: '9:00 AM',
    occurredAt: new Date(2026, 5, 10, 9).getTime(),
    source: 'manual',
    createdAt: new Date(2026, 5, 10, 9).getTime(),
    ...over,
  } as IncomeItem;
}

const mockAddIncome = jest.fn();
const mockUpdateIncome = jest.fn();
const mockMoveIncomeToBin = jest.fn();
const mockRestoreIncome = jest.fn();
const mockAddExpense = jest.fn();
const mockUpdateExpense = jest.fn();
const mockSetExpenseAccount = jest.fn();

function seed(incomes: IncomeItem[] = []) {
  useAccountsStore.setState({
    accounts: [account('primary'), account('savings', { sortOrder: 1 }), account('old', { archived: true, sortOrder: 2 })],
    transfers: [],
    links: new Map(),
    hydrated: true,
    setExpenseAccount: mockSetExpenseAccount,
  });
  useIncomeStore.setState({
    incomes,
    hydrated: true,
    addIncome: mockAddIncome,
    updateIncome: mockUpdateIncome,
    moveToBin: mockMoveIncomeToBin,
    restoreIncome: mockRestoreIncome,
  });
  useExpensesStore.setState({
    expenses: [],
    addExpense: mockAddExpense,
    updateExpense: mockUpdateExpense,
  } as never);
  useIncomeCategoriesStore.setState({ customs: [] });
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

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
}

function byTestId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function pressable(r: ReactTestRenderer, label: string): ReactTestInstance {
  const found = r.root.findAll(
    (n: ReactTestInstance) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
  if (!found.length) throw new Error(`No pressable labelled ${label}`);
  return found[0];
}

function press(r: ReactTestRenderer, label: string) {
  const node = pressable(r, label);
  act(() => {
    node.props.onPress();
  });
}

function saveButton(r: ReactTestRenderer): ReactTestInstance {
  const hosts = r.root.findAll(
    (n) =>
      typeof n.type === 'string' &&
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityState &&
      'busy' in n.props.accessibilityState,
  );
  return hosts[hosts.length - 1];
}

async function pressSave(r: ReactTestRenderer, times = 1) {
  const label = saveButton(r).props.accessibilityLabel;
  const node = pressable(r, label);
  await act(async () => {
    const calls = [];
    for (let i = 0; i < times; i++) calls.push(node.props.onPress());
    await Promise.all(calls);
  });
}

function typeAmount(r: ReactTestRenderer, keys: string) {
  for (const k of keys) press(r, k === '.' ? t('keypad.decimal') : k);
}

function chipLabel(r: ReactTestRenderer): string {
  return byTestId(r, 'account-picker-chip')[0].props.accessibilityLabel;
}

beforeEach(() => {
  for (const m of [
    mockSafePush,
    mockSafeBack,
    mockSafeReplace,
    mockAddIncome,
    mockUpdateIncome,
    mockMoveIncomeToBin,
    mockRestoreIncome,
    mockAddExpense,
    mockUpdateExpense,
    mockSetExpenseAccount,
  ])
    m.mockReset();
  mockAddIncome.mockResolvedValue('new-income');
  mockUpdateIncome.mockResolvedValue(undefined);
  mockMoveIncomeToBin.mockResolvedValue(undefined);
  mockRestoreIncome.mockResolvedValue(undefined);
  mockAddExpense.mockResolvedValue('new-expense');
  mockUpdateExpense.mockResolvedValue(undefined);
  mockSetExpenseAccount.mockResolvedValue(undefined);
  mockParams = {};
  mockDateSheet = null;
  useSettingsStore.setState({ language: 'en' });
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

describe('Expense | Income switch', () => {
  it('switches the title, hides the scan button and saves income only', async () => {
    seed();
    const r = render(createElement(EntryComposer));
    expect(texts(r)).toContain(t('expenses.add.title'));
    expect(pressable(r, t('expenses.scanA11y'))).toBeTruthy();
    press(r, t('income.mode.income'));
    expect(texts(r)).toContain(t('income.add.title'));
    expect(r.root.findAll((n) => n.props.accessibilityLabel === t('expenses.scanA11y'))).toHaveLength(0);
    expect(byTestId(r, 'income-category-Salary').length).toBeGreaterThan(0);
    typeAmount(r, '1500');
    await pressSave(r);
    expect(mockAddIncome).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 150_000, category: 'Other', accountId: 'primary', source: 'manual' }),
    );
    expect(mockAddExpense).not.toHaveBeenCalled();
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
  });

  it('keeps the typed amount when switching modes and back', () => {
    seed();
    const r = render(createElement(EntryComposer));
    typeAmount(r, '42');
    press(r, t('income.mode.income'));
    press(r, t('income.mode.expense'));
    expect(saveButton(r).props.accessibilityState.disabled).toBe(false);
  });

  it('add-income opens straight into income mode', () => {
    seed();
    const r = render(createElement(AddIncome));
    expect(texts(r)).toContain(t('income.add.title'));
  });
});

describe('income amount edge cases', () => {
  it('Save is disabled for empty, zero and below-zero amounts', async () => {
    seed();
    const r = render(createElement(AddIncome));
    const off = () => saveButton(r).props.accessibilityState.disabled;
    expect(off()).toBe(true);
    typeAmount(r, '0.00');
    expect(off()).toBe(true);
    const back = r.root.find(
      (n) => n.props.accessibilityLabel === t('keypad.back') && typeof n.props.onLongPress === 'function',
    );
    act(() => back.props.onLongPress());
    typeAmount(r, '5');
    press(r, t('keypad.minus'));
    typeAmount(r, '6');
    expect(off()).toBe(true);
    await pressSave(r);
    expect(mockAddIncome).not.toHaveBeenCalled();
  });

  it('rejects pasted amounts with commas, Urdu digits, signs or too many decimals', () => {
    seed();
    for (const amount of ['1,500', '۱۲۳', '-50', '12.345', '1e5', ' 100', '12345678901']) {
      mockParams = { amount, mode: 'income' };
      const r = render(createElement(EntryComposer));
      expect(saveButton(r).props.accessibilityState.disabled).toBe(true);
    }
  });

  it('accepts a clean decimal amount from the link', async () => {
    seed();
    mockParams = { amount: '1500.5', mode: 'income' };
    const r = render(createElement(EntryComposer));
    await pressSave(r);
    expect(mockAddIncome).toHaveBeenCalledWith(expect.objectContaining({ amount: 150_050 }));
  });

  it('a double-tap on Save records one income', async () => {
    seed();
    const r = render(createElement(AddIncome));
    typeAmount(r, '99');
    await pressSave(r, 3);
    expect(mockAddIncome).toHaveBeenCalledTimes(1);
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
  });

  it('a failed save keeps the form and allows a retry', async () => {
    seed();
    mockAddIncome.mockRejectedValueOnce(new Error('Account is in the bin.'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = render(createElement(AddIncome));
    typeAmount(r, '7');
    await pressSave(r);
    expect(mockSafeBack).not.toHaveBeenCalled();
    await pressSave(r);
    expect(mockAddIncome).toHaveBeenCalledTimes(2);
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });
});

describe('income date and account', () => {
  it('clamps a future date to now', async () => {
    seed();
    const r = render(createElement(AddIncome));
    expect(mockDateSheet).not.toBeNull();
    act(() => {
      mockDateSheet?.onSelect(new Date(NOW + 3 * DAY));
    });
    typeAmount(r, '10');
    await pressSave(r);
    const at: Date = mockAddIncome.mock.calls[0][0].occurredAt;
    expect(at.getTime()).toBeLessThanOrEqual(NOW);
  });

  it('defaults to a usable account even when the link names an archived one', () => {
    seed();
    mockParams = { mode: 'income', accountId: 'old' };
    const r = render(createElement(EntryComposer));
    expect(chipLabel(r)).toBe(t('accounts.picker.a11y', { name: 'Primary' }));
  });

  it('honours a usable account from the link', async () => {
    seed();
    mockParams = { mode: 'income', accountId: 'savings' };
    const r = render(createElement(EntryComposer));
    typeAmount(r, '1');
    await pressSave(r);
    expect(mockAddIncome).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'savings' }));
  });
});

describe('edit income', () => {
  it('prefills amount, category, note and account, and hides the switch', async () => {
    seed([income()]);
    mockParams = { id: 'i1' };
    const r = render(createElement(AddIncome));
    expect(texts(r)).toContain(t('income.edit.title'));
    expect(r.root.findAll((n) => n.props.accessibilityLabel === t('income.mode.expense'))).toHaveLength(0);
    expect(chipLabel(r)).toBe(t('accounts.picker.a11y', { name: 'Savings' }));
    const note = r.root.find(
      (n) => n.props.accessibilityLabel === t('expenses.noteA11y') && typeof n.props.onChangeText === 'function',
    );
    expect(note.props.value).toBe('June pay');
    expect(saveButton(r).props.accessibilityLabel).toBe(t('expenses.saveChanges'));
    await pressSave(r);
    expect(mockUpdateIncome).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ amount: 250_075, category: 'Salary', accountId: 'savings', note: 'June pay' }),
    );
    expect(mockAddIncome).not.toHaveBeenCalled();
  });

  it('closing the form does not save', () => {
    seed([income()]);
    mockParams = { id: 'i1' };
    const r = render(createElement(AddIncome));
    typeAmount(r, '5');
    press(r, t('expenses.close'));
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
    expect(mockUpdateIncome).not.toHaveBeenCalled();
  });
});

describe('income detail and list', () => {
  it('detail has a labelled edit button and delete offers Undo', async () => {
    seed([income()]);
    mockParams = { id: 'i1' };
    const r = render(createElement(IncomeDetail));
    press(r, t('income.detail.edit'));
    expect(mockSafePush).toHaveBeenCalledWith({ pathname: '/add-income', params: { id: 'i1' } });
    const del = pressable(r, t('income.detail.delete'));
    await act(async () => {
      await del.props.onPress();
    });
    expect(mockMoveIncomeToBin).toHaveBeenCalledWith('i1');
    expect(mockSafeBack).toHaveBeenCalled();
    expect(useSnackbarStore.getState().current?.message).toBe(t('income.snackbar.deleted'));
    await act(async () => {
      useSnackbarStore.getState().action();
    });
    expect(mockRestoreIncome).toHaveBeenCalledWith('i1');
  });

  it('detail shows the not-found state for income in the bin', () => {
    seed([income({ deletedAt: NOW })]);
    mockParams = { id: 'i1' };
    const r = render(createElement(IncomeDetail));
    expect(texts(r)).toContain(t('income.detail.notFound'));
  });

  it('list add button is labelled and the empty state offers to add', () => {
    seed([]);
    const r = render(createElement(IncomeList));
    press(r, t('income.list.addA11y'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-income');
    expect(texts(r)).toContain(t('income.list.emptyTitle'));
  });

  it('list ignores a negative or junk month offset', () => {
    seed([income({ occurredAt: NOW, date: '2026-06-15' })]);
    for (const month of ['-3', 'abc', '']) {
      mockParams = { month };
      const r = render(createElement(IncomeList));
      expect(texts(r).some((s) => s.includes('2026'))).toBe(true);
    }
  });
});

describe('new income category sheet', () => {
  function nameField(r: ReactTestRenderer) {
    return r.root.find(
      (n) => n.props.accessibilityLabel === t('income.category.name') && typeof n.props.onChangeText === 'function',
    );
  }

  it('disables Add for blank names, flags duplicates of built-ins and clears on typing', () => {
    seed();
    const onAdded = jest.fn();
    const r = render(createElement(IncomeCategorySheet, { visible: true, onClose: () => undefined, onAdded }));
    const add = () =>
      r.root.find(
        (n) => typeof n.type === 'string' && n.props.accessibilityLabel === t('income.category.add'),
      );
    expect(add().props.accessibilityState.disabled).toBe(true);
    act(() => nameField(r).props.onChangeText('   '));
    expect(add().props.accessibilityState.disabled).toBe(true);
    act(() => nameField(r).props.onChangeText('  salary '));
    press(r, t('income.category.add'));
    expect(onAdded).not.toHaveBeenCalled();
    expect(nameField(r).props.value).toBe('  salary ');
    const errorShown = texts(r).filter((s) => s && s !== t('income.category.add') && s !== t('income.category.name') && s !== t('income.category.sheetTitle'));
    expect(errorShown.length).toBeGreaterThan(0);
    act(() => nameField(r).props.onChangeText('Freelance 💻'));
    expect(texts(r)).not.toContain(errorShown[0]);
    press(r, t('income.category.add'));
    expect(onAdded).toHaveBeenCalledWith('Freelance 💻');
  });

  it('has a text field, so it does not dismiss the keyboard', () => {
    seed();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    render(createElement(IncomeCategorySheet, { visible: true, onClose: () => undefined, onAdded: () => undefined }));
    expect(dismiss).not.toHaveBeenCalled();
    dismiss.mockRestore();
  });
});
