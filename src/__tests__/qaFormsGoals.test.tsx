import { createElement } from 'react';
import { Keyboard, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
const mockSafeBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
let mockCalendar: { onDayPress: (d: unknown) => void; minDate?: string; maxDate?: string } | null =
  null;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: (href: string) => mockReplace(href) },
}));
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
  Calendar: (p: typeof mockCalendar) => {
    mockCalendar = p;
    return null;
  },
  LocaleConfig: { locales: {} },
}));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));

import AddGoal from '../../app/add-goal';
import GoalDetail from '../../app/goal/[id]';
import { DatePickerSheet } from '../components/DatePickerSheet';
import { GoalEntrySheet } from '../components/goals/GoalEntrySheet';
import { MarkBoughtSheet } from '../components/goals/MarkBoughtSheet';
import { GOAL_NAME_MAX_LENGTH } from '../db/repositories/goals';
import { t } from '../i18n';
import type { AccountItem } from '../lib/accountBalance';
import type { GoalEntryItem, GoalItem } from '../lib/goalProgress';
import { formatAmount } from '../lib/money';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

function goal(over: Partial<GoalItem> = {}): GoalItem {
  return {
    id: 'g1',
    name: 'Phone',
    icon: 'phone',
    color: '#8FB3E0',
    targetAmount: 100_000,
    status: 'active',
    createdAt: NOW - 10 * DAY,
    ...over,
  };
}

function entry(over: Partial<GoalEntryItem> = {}): GoalEntryItem {
  const occurredAt = over.occurredAt ?? NOW - DAY;
  return {
    id: 'e1',
    goalId: 'g1',
    accountId: 'primary',
    kind: 'deposit',
    amount: 2_000,
    date: '2026-06-14',
    time: '12:00 PM',
    occurredAt,
    createdAt: occurredAt,
    ...over,
  };
}

const primary: AccountItem = {
  id: 'primary',
  name: 'Primary',
  kind: 'cash',
  icon: 'wallet',
  color: '#A9B0A8',
  openingBalance: 5_000,
  balanceStartAt: 0,
  isDefault: true,
  archived: false,
  sortOrder: 0,
  createdAt: 0,
};

const mockAddGoal = jest.fn();
const mockUpdateGoal = jest.fn();
const mockAddEntry = jest.fn();
const mockDeleteEntry = jest.fn();
const mockRestoreEntry = jest.fn();
const mockMoveToBin = jest.fn();
const mockRestoreGoal = jest.fn();
const mockMarkBought = jest.fn();

function seed(goals: GoalItem[] = [goal()], entries: GoalEntryItem[] = [entry()]) {
  useAccountsStore.setState({ accounts: [primary], transfers: [], links: new Map(), hydrated: true });
  useIncomeStore.setState({ incomes: [] });
  useExpensesStore.setState({ expenses: [] } as never);
  useGoalsStore.setState({
    goals,
    entries,
    hydrated: true,
    addGoal: mockAddGoal,
    updateGoal: mockUpdateGoal,
    addEntry: mockAddEntry,
    deleteEntry: mockDeleteEntry,
    restoreEntry: mockRestoreEntry,
    moveToBin: mockMoveToBin,
    restoreGoal: mockRestoreGoal,
    markBought: mockMarkBought,
  });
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

function byTestId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
}

function press(r: ReactTestRenderer, label: string) {
  const node = r.root.find(
    (n: ReactTestInstance) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
  act(() => {
    node.props.onPress();
  });
}

function byId(r: ReactTestRenderer, id: string) {
  return r.root.find((n) => n.props.testID === id && typeof n.props.onPress === 'function');
}

async function pressId(r: ReactTestRenderer, id: string, times = 1) {
  const node = byId(r, id);
  await act(async () => {
    const calls = [];
    for (let i = 0; i < times; i++) calls.push(node.props.onPress());
    await Promise.all(calls);
  });
}

function typeAmount(r: ReactTestRenderer, keys: string) {
  for (const k of keys) press(r, k === '.' ? t('keypad.decimal') : k);
}

function nameInput(r: ReactTestRenderer) {
  return r.root.find(
    (n) => n.props.testID === 'goal-name' && typeof n.props.onChangeText === 'function',
  );
}

function typeName(r: ReactTestRenderer, value: string) {
  const node = nameInput(r);
  act(() => {
    node.props.onChangeText(value);
  });
}

beforeEach(() => {
  for (const m of [
    mockSafePush,
    mockSafeBack,
    mockReplace,
    mockAddGoal,
    mockUpdateGoal,
    mockAddEntry,
    mockDeleteEntry,
    mockRestoreEntry,
    mockMoveToBin,
    mockRestoreGoal,
    mockMarkBought,
  ])
    m.mockReset();
  mockAddGoal.mockResolvedValue('g-new');
  mockUpdateGoal.mockResolvedValue(undefined);
  mockAddEntry.mockResolvedValue('e-new');
  mockDeleteEntry.mockResolvedValue(undefined);
  mockRestoreEntry.mockResolvedValue(undefined);
  mockMoveToBin.mockResolvedValue(undefined);
  mockRestoreGoal.mockResolvedValue(undefined);
  mockMarkBought.mockResolvedValue({ expenseId: 'x', purchaseEntryId: 'p' });
  mockParams = {};
  mockCalendar = null;
  useSettingsStore.setState({ language: 'en' });
  useDialogStore.setState({ visible: false });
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

describe('new goal form', () => {
  it('requires a name, shows the error, and clears it once typed', async () => {
    seed([]);
    const r = render(createElement(AddGoal));
    typeAmount(r, '500');
    await pressId(r, 'goal-save');
    expect(mockAddGoal).not.toHaveBeenCalled();
    expect(texts(r)).toContain(t('goals.form.nameRequired'));
    typeName(r, '    ');
    await pressId(r, 'goal-save');
    expect(mockAddGoal).not.toHaveBeenCalled();
    expect(texts(r)).toContain(t('goals.form.nameRequired'));
    typeName(r, 'Bike');
    expect(texts(r)).not.toContain(t('goals.form.nameRequired'));
  });

  it('refuses an empty, zero or below-zero target', async () => {
    seed([]);
    const r = render(createElement(AddGoal));
    typeName(r, 'Bike');
    await pressId(r, 'goal-save');
    typeAmount(r, '0');
    await pressId(r, 'goal-save');
    typeAmount(r, '.00');
    await pressId(r, 'goal-save');
    press(r, t('keypad.back'));
    press(r, t('keypad.back'));
    press(r, t('keypad.back'));
    press(r, t('keypad.back'));
    typeAmount(r, '5');
    press(r, t('keypad.minus'));
    typeAmount(r, '9');
    await pressId(r, 'goal-save');
    expect(mockAddGoal).not.toHaveBeenCalled();
  });

  it('saves a trimmed name, a decimal target and no date, then opens the goal', async () => {
    seed([]);
    const r = render(createElement(AddGoal));
    typeName(r, '  New bike 🚲  ');
    typeAmount(r, '1250.5');
    await pressId(r, 'goal-save');
    expect(mockAddGoal).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New bike 🚲', targetAmount: 125_050, targetDate: null }),
    );
    expect(mockReplace).toHaveBeenCalledWith('/goal/g-new');
  });

  it('caps a huge target to the keypad limits instead of overflowing', async () => {
    seed([]);
    const r = render(createElement(AddGoal));
    typeName(r, 'House');
    for (let i = 0; i < 70; i++) press(r, '9');
    await pressId(r, 'goal-save');
    expect(mockAddGoal).toHaveBeenCalledTimes(1);
    const call = mockAddGoal.mock.calls[0][0];
    expect(Number.isSafeInteger(call.targetAmount)).toBe(true);
    expect(call.targetAmount).toBeGreaterThan(0);
    expect(call.targetAmount).toBeLessThanOrEqual(999_999_999_999);
  });

  it('limits the name field to the stored maximum', () => {
    seed([]);
    const r = render(createElement(AddGoal));
    expect(nameInput(r).props.maxLength).toBe(GOAL_NAME_MAX_LENGTH);
  });

  it('a double-tap on Save creates one goal', async () => {
    seed([]);
    const r = render(createElement(AddGoal));
    typeName(r, 'Laptop');
    typeAmount(r, '900');
    await pressId(r, 'goal-save', 3);
    expect(mockAddGoal).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('closing does not save', () => {
    seed([]);
    const r = render(createElement(AddGoal));
    typeName(r, 'Draft');
    typeAmount(r, '1');
    press(r, t('goals.form.close'));
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
    expect(mockAddGoal).not.toHaveBeenCalled();
  });

  it('dismisses the keyboard before opening the target date picker', () => {
    seed([]);
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const r = render(createElement(AddGoal));
    press(r, t('goals.form.dateA11y', { value: t('goals.form.dateNone') }));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });
});

describe('edit goal form', () => {
  it('prefills name, target and a past target date and keeps the date on save', async () => {
    const past = new Date(2026, 0, 10, 12).getTime();
    seed([goal({ name: 'Phone', targetAmount: 123_456, targetDate: past })]);
    mockParams = { id: 'g1' };
    const r = render(createElement(AddGoal));
    expect(nameInput(r).props.value).toBe('Phone');
    expect(texts(r)).toContain(t('goals.form.editTitle'));
    expect(byTestId(r, 'goal-date-clear')).toHaveLength(1);
    await pressId(r, 'goal-save');
    expect(mockUpdateGoal).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ name: 'Phone', targetAmount: 123_456 }),
    );
    expect(mockUpdateGoal.mock.calls[0][1].targetDate.getTime()).toBe(past);
    expect(mockSafeBack).toHaveBeenCalled();
  });

  it('clearing the date saves null', async () => {
    seed([goal({ targetDate: NOW + 30 * DAY })]);
    mockParams = { id: 'g1' };
    const r = render(createElement(AddGoal));
    press(r, t('goals.form.dateClear'));
    expect(byTestId(r, 'goal-date-clear')).toHaveLength(0);
    await pressId(r, 'goal-save');
    expect(mockUpdateGoal.mock.calls[0][1].targetDate).toBeNull();
  });

  it('a goal in the bin shows a not-found dialog and disables Save', () => {
    seed([goal({ deletedAt: NOW })]);
    mockParams = { id: 'g1' };
    const r = render(createElement(AddGoal));
    expect(useDialogStore.getState().visible).toBe(true);
    expect(useDialogStore.getState().message).toBe(t('goals.form.notFound'));
    expect(byTestId(r, 'goal-save')[0].props.accessibilityState.disabled).toBe(true);
  });
});

describe('target date picker', () => {
  it('ignores past days in future mode and returns noon of the chosen day', () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    render(
      createElement(DatePickerSheet, {
        visible: true,
        future: true,
        date: new Date(NOW),
        onSelect,
        onClose,
      }),
    );
    expect(mockCalendar?.minDate).toBe('2026-06-15');
    act(() => {
      mockCalendar?.onDayPress({ dateString: '2026-06-14', year: 2026, month: 6, day: 14 });
    });
    expect(onSelect).not.toHaveBeenCalled();
    act(() => {
      mockCalendar?.onDayPress({ dateString: '2026-06-15', year: 2026, month: 6, day: 15 });
    });
    expect(onSelect).toHaveBeenCalledWith(new Date(2026, 5, 15, 12, 0));
    expect(onClose).toHaveBeenCalled();
  });

  it('refuses future days for entry dates', () => {
    const onSelect = jest.fn();
    render(
      createElement(DatePickerSheet, {
        visible: true,
        date: new Date(NOW),
        onSelect,
        onClose: () => undefined,
      }),
    );
    expect(mockCalendar?.maxDate).toBe('2026-06-15');
    act(() => {
      mockCalendar?.onDayPress({ dateString: '2026-06-16', year: 2026, month: 6, day: 16 });
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('add money and withdraw', () => {
  it('blocks withdrawing more than saved and clears the error when the amount drops', async () => {
    seed();
    const r = render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'withdraw', onClose: () => undefined }));
    typeAmount(r, '20.01');
    expect(byTestId(r, 'goal-entry-error')).toHaveLength(1);
    await pressId(r, 'goal-entry-save');
    expect(mockAddEntry).not.toHaveBeenCalled();
    press(r, t('keypad.back'));
    expect(byTestId(r, 'goal-entry-error')).toHaveLength(0);
    await pressId(r, 'goal-entry-save');
    expect(mockAddEntry).toHaveBeenCalledWith('g1', expect.objectContaining({ kind: 'withdraw', amount: 2_000 }));
  });

  it('with nothing saved any withdrawal is too much', async () => {
    seed([goal()], []);
    const r = render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'withdraw', onClose: () => undefined }));
    typeAmount(r, '.01');
    expect(byTestId(r, 'goal-entry-error')).toHaveLength(1);
    expect(texts(r)).toContain(t('goals.sheet.tooMuch', { amount: formatAmount(0) }));
  });

  it('Save stays disabled for an empty or zero amount', () => {
    seed();
    const r = render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose: () => undefined }));
    const isDisabled = () => byTestId(r, 'goal-entry-save')[0].props.accessibilityState.disabled;
    expect(isDisabled()).toBe(true);
    typeAmount(r, '0.0');
    expect(isDisabled()).toBe(true);
    typeAmount(r, '1');
    expect(isDisabled()).toBe(false);
  });

  it('warns on a deposit above the account balance, even a negative one, but saves', async () => {
    seed();
    useAccountsStore.setState({ accounts: [{ ...primary, openingBalance: -500 }] });
    const onClose = jest.fn();
    const r = render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose }));
    typeAmount(r, '1');
    expect(byTestId(r, 'goal-entry-warning')).toHaveLength(1);
    await pressId(r, 'goal-entry-save');
    expect(mockAddEntry).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });

  it('a double-tap on Save adds one entry and trims the note', async () => {
    seed();
    const r = render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose: () => undefined }));
    typeAmount(r, '3');
    const note = r.root.find(
      (n) => n.props.accessibilityLabel === t('goals.sheet.noteA11y') && typeof n.props.onChangeText === 'function',
    );
    act(() => note.props.onChangeText('   '));
    await pressId(r, 'goal-entry-save', 2);
    expect(mockAddEntry).toHaveBeenCalledTimes(1);
    expect(mockAddEntry.mock.calls[0][1].note).toBeUndefined();
  });

  it('a failed save keeps the sheet open and lets the user retry', async () => {
    seed();
    mockAddEntry.mockRejectedValueOnce(new Error('Goal is not active.'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const onClose = jest.fn();
    const r = render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose }));
    typeAmount(r, '3');
    await pressId(r, 'goal-entry-save');
    expect(onClose).not.toHaveBeenCalled();
    expect(useDialogStore.getState().visible).toBe(true);
    await pressId(r, 'goal-entry-save');
    expect(mockAddEntry).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  it('the entry sheet has a note field, so it leaves the keyboard alone', () => {
    seed();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    render(createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose: () => undefined }));
    expect(dismiss).not.toHaveBeenCalled();
    dismiss.mockRestore();
  });
});

describe('mark bought', () => {
  it('prefills the saved amount and blocks a cleared price while recording', async () => {
    seed();
    const r = render(createElement(MarkBoughtSheet, { visible: true, goalId: 'g1', onClose: () => undefined }));
    const back = r.root.find(
      (n) => n.props.accessibilityLabel === t('keypad.back') && typeof n.props.onLongPress === 'function',
    );
    act(() => back.props.onLongPress());
    await pressId(r, 'goal-bought-confirm');
    expect(mockMarkBought).not.toHaveBeenCalled();
    await act(async () => {
      byId(r, 'goal-bought-toggle').props.onPress();
    });
    await pressId(r, 'goal-bought-confirm', 2);
    expect(mockMarkBought).toHaveBeenCalledTimes(1);
    expect(mockMarkBought).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ createExpense: false, price: 0, accountId: 'primary' }),
    );
  });
});

describe('goal detail', () => {
  it('the header has one labelled More button that holds Edit goal', () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    press(r, t('goals.detail.more'));
    press(r, t('goals.detail.edit'));
    expect(mockSafePush).toHaveBeenCalledWith('/add-goal?id=g1');
  });

  it('deleting a history entry offers Undo that restores it', async () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    await pressId(r, 'goal-entry-e1');
    press(r, `${t('goals.detail.entryDelete')}. ${t('goals.detail.entryDeleteBody')}`);
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(mockDeleteEntry).toHaveBeenCalledWith('e1');
    expect(useSnackbarStore.getState().current?.message).toBe(t('goals.snackbar.entryDeleted'));
    await act(async () => {
      useSnackbarStore.getState().action();
    });
    expect(mockRestoreEntry).toHaveBeenCalledWith('e1');
  });

  it('deleting the goal goes back and Undo restores it', async () => {
    seed();
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    press(r, t('goals.detail.more'));
    press(r, `${t('goals.detail.delete')}. ${t('goals.detail.deleteBody')}`);
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(mockMoveToBin).toHaveBeenCalledWith('g1');
    expect(mockSafeBack).toHaveBeenCalled();
    await act(async () => {
      useSnackbarStore.getState().action();
    });
    expect(mockRestoreGoal).toHaveBeenCalledWith('g1');
  });

  it('a goal with a past target date is flagged overdue, not a negative monthly plan', () => {
    seed([goal({ targetDate: NOW - 5 * DAY })]);
    mockParams = { id: 'g1' };
    const r = render(createElement(GoalDetail));
    expect(texts(r)).toContain(t('goals.card.overdue'));
  });
});
