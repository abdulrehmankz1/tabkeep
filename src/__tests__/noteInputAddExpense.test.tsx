import { act, create, ReactTestInstance } from 'react-test-renderer';
import { Keyboard, StyleSheet, TextInput } from 'react-native';

const mockAddExpense = jest.fn().mockResolvedValue(undefined);
const mockUpdateExpense = jest.fn().mockResolvedValue(undefined);
const mockSafeBack = jest.fn();
const mockSafeReplace = jest.fn();
let mockParams: Record<string, string> = { amount: '250' };
const mockExpenses = [
  { id: 'x1', note: 'Lunch', amount: -120000, category: 'Bills', occurredAt: new Date(2026, 0, 2).getTime() },
];

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = { duration: () => chain, easing: () => chain, delay: () => chain };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    Easing: { bezier: () => ({}) },
    FadeIn: chain,
    FadeInUp: chain,
    LinearTransition: chain,
    FadeOut: chain,
    SlideInDown: chain,
    SlideOutDown: chain,
    useReducedMotion: () => true,
    useSharedValue: (v: number) => ({ get: () => v, set: () => undefined }),
    useAnimatedStyle: () => ({}),
    withTiming: (v: unknown) => v,
    withSequence: (...a: unknown[]) => a[a.length - 1],
  };
});
jest.mock('../lib/navGuard', () => ({
  safeBack: () => mockSafeBack(),
  safeReplace: (href: string) => mockSafeReplace(href),
  safePush: jest.fn(),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/CategoryPicker', () => ({ CategoryPicker: () => null, CategoryGridSheet: () => null }));
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/NumericKeypad', () => ({
  KEY_HEIGHT: 56,
  KEY_HEIGHT_COMPACT: 48,
  NumericKeypad: function NumericKeypad() {
    return null;
  },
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
  const state = { accounts: [], links: new Map(), setExpenseAccount: jest.fn() };
  const useAccountsStore = (sel: (s: typeof state) => unknown) => sel(state);
  useAccountsStore.getState = () => state;
  return { useAccountsStore, getDefaultAccountId: () => undefined };
});
jest.mock('../store/useIncomeStore', () => {
  const state = { incomes: [], addIncome: jest.fn(), updateIncome: jest.fn() };
  const useIncomeStore = (sel: (s: typeof state) => unknown) => sel(state);
  useIncomeStore.getState = () => state;
  return { useIncomeStore };
});
jest.mock('../components/accounts', () => ({
  AccountPickerChip: () => null,
  PayerPickerChip: () => null,
  PayerDebtNote: () => null,
}));

import AddExpense from '../../app/add-expense';
import { NOTE_MAX_LENGTH, shouldShowKeypad } from '../lib/noteInput';

function setup() {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<AddExpense />);
  });
  const note = () => tree.root.findByType(TextInput);
  const keypadShown = () => tree.root.findAll((n) => (n.type as { name?: string }).name === 'NumericKeypad').length > 0;
  const buttons = () =>
    tree.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && typeof n.type !== 'string');
  const save = () => buttons().filter((n) => /save/i.test(String(n.props.accessibilityLabel)))[0];
  const byLabel = (label: string | RegExp) =>
    buttons().find((n) => (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(String(n.props.accessibilityLabel))));
  return { tree, note, keypadShown, save, byLabel };
}

function ancestorMinHeight(node: ReactTestInstance): number {
  let cur: ReactTestInstance | null = node.parent;
  while (cur) {
    const flat = StyleSheet.flatten(cur.props.style) as { minHeight?: number } | undefined;
    if (flat && typeof flat.minHeight === 'number') return flat.minHeight;
    cur = cur.parent;
  }
  return 0;
}

describe('shouldShowKeypad', () => {
  it('hides the keypad only while the note is focused', () => {
    expect(shouldShowKeypad(false)).toBe(true);
    expect(shouldShowKeypad(true)).toBe(false);
  });
});

describe('Add Expense note field', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { amount: '250' };
  });

  it('is a single-line TextField limited to 200 characters, at least 52 tall, with no fixed height', () => {
    const { note } = setup();
    expect(note().props.maxLength).toBe(NOTE_MAX_LENGTH);
    expect(NOTE_MAX_LENGTH).toBe(200);
    expect(note().props.multiline).toBe(false);
    expect(note().props.numberOfLines).toBe(1);
    const flat = StyleSheet.flatten(note().props.style) as { minHeight?: number; height?: number };
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    expect(flat.height).toBeUndefined();
    expect(ancestorMinHeight(note())).toBeGreaterThanOrEqual(52);
  });

  it('saves the typed note, falling back to the category when the note is blank', async () => {
    const { note, save } = setup();
    await act(async () => note().props.onChangeText('  chai اردو 😀  '));
    await act(async () => {
      await save().props.onPress();
    });
    expect(mockAddExpense).toHaveBeenLastCalledWith(expect.objectContaining({ note: 'chai اردو 😀', amount: -25000, category: 'Food' }));

    const second = setup();
    await act(async () => second.note().props.onChangeText('   '));
    await act(async () => {
      await second.save().props.onPress();
    });
    expect(mockAddExpense).toHaveBeenLastCalledWith(expect.objectContaining({ note: 'Food' }));
  });

  it('hides the keypad while the note is focused and restores it on blur; Save stays visible', () => {
    const { note, keypadShown, save } = setup();
    expect(keypadShown()).toBe(true);
    act(() => note().props.onFocus());
    expect(keypadShown()).toBe(false);
    expect(save()).toBeDefined();
    act(() => note().props.onBlur());
    expect(keypadShown()).toBe(true);
  });

  it('blurs the note when the keyboard is hidden (hardware back)', () => {
    let hideHandler: (() => void) | undefined;
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, cb: () => void) => {
      if (event === 'keyboardDidHide') hideHandler = cb;
      return { remove: jest.fn() };
    }) as never);
    const { note } = setup();
    const blur = jest.fn();
    (note().instance as unknown as { blur: () => void }).blur = blur;
    act(() => hideHandler?.());
    expect(hideHandler).toBeDefined();
    expect(blur).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('Add Expense composer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { amount: '250' };
  });

  it('labels the primary action with the amount and category', () => {
    const { save } = setup();
    expect(String(save().props.accessibilityLabel)).toMatch(/^Save .*250 · Food$/);
    expect(save().props.disabled).toBeFalsy();
  });

  it('shows a disabled plain Save with no amount', () => {
    mockParams = {};
    const { save } = setup();
    expect(save().props.accessibilityLabel).toBe('Save');
    expect(save().props.disabled).toBe(true);
  });

  it('does not render preset amount chips', () => {
    const { byLabel } = setup();
    expect(byLabel(/^Set amount to /)).toBeUndefined();
  });

  it('shows recent categories first and lets a tile change the category', async () => {
    const { byLabel, save } = setup();
    const bills = byLabel('Bills category');
    expect(bills).toBeDefined();
    await act(async () => bills!.props.onPress());
    expect(String(save().props.accessibilityLabel)).toMatch(/· Bills$/);
    expect(byLabel('All categories')).toBeDefined();
  });

  it('the camera icon opens Scan receipt', async () => {
    const { byLabel } = setup();
    const camera = byLabel('Scan a receipt instead');
    expect(camera).toBeDefined();
    await act(async () => camera!.props.onPress());
    expect(mockSafeReplace).toHaveBeenCalledWith('/scan-receipt');
  });

  it('edit mode prefills, hides the camera and says Save changes', async () => {
    mockParams = { id: 'x1' };
    const { byLabel, save, note } = setup();
    expect(byLabel('Scan a receipt instead')).toBeUndefined();
    expect(save().props.accessibilityLabel).toBe('Save changes');
    expect(note().props.value).toBe('Lunch');
    await act(async () => {
      await save().props.onPress();
    });
    expect(mockUpdateExpense).toHaveBeenCalledWith('x1', expect.objectContaining({ amount: -120000, category: 'Bills', note: 'Lunch' }));
  });
});
