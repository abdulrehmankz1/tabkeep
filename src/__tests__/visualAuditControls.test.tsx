import { createElement } from 'react';
import { FlatList, StyleSheet, Switch, Text, View } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

let mockReduceMotion = true;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  router: { replace: jest.fn() },
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('react-native-reanimated', () => ({
  ...require('./fixtures/reanimatedMock.cjs'),
  useReducedMotion: () => mockReduceMotion,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View: SafeView } = require('react-native');
  return {
    SafeAreaView: SafeView,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-calendars', () => ({ Calendar: () => null, LocaleConfig: { locales: {} } }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/CategoryPicker', () => ({
  CategoryPicker: () => null,
  CategoryGridSheet: () => null,
}));

import { AccountPickerChip } from '../components/accounts/AccountPickerChip';
import { CategoryTile, TileGrid } from '../components/composer/CategoryTiles';
import { DateTimeChips } from '../components/composer/DateTimeChips';
import { GoalEntrySheet } from '../components/goals/GoalEntrySheet';
import { MarkBoughtSheet } from '../components/goals/MarkBoughtSheet';
import { TimePickerSheet } from '../components/TimePickerSheet';
import { SegmentedUnderline } from '../components/ui/SegmentedUnderline';
import { TextField } from '../components/ui/TextField';
import type { AccountItem } from '../lib/accountBalance';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { darkColors, lightColors, spacing } from '../theme';

const primary: AccountItem = {
  id: 'primary',
  name: 'Cash',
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

function seed() {
  useAccountsStore.setState({ accounts: [primary], transfers: [], links: new Map(), hydrated: true });
  useIncomeStore.setState({ incomes: [] });
  useExpensesStore.setState({ expenses: [] } as never);
  useGoalsStore.setState({
    goals: [
      {
        id: 'g1',
        name: 'Phone',
        icon: 'phone',
        color: '#8FB3E0',
        targetAmount: 100_000,
        status: 'active',
        createdAt: 0,
      },
    ],
    entries: [],
    hydrated: true,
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

function flat(node: ReactTestInstance) {
  const style = node.props.style;
  return StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style);
}

function hostByTestId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

beforeEach(() => {
  mockReduceMotion = true;
  useSettingsStore.setState({ language: 'en', themePreference: 'dark' });
  jest.useFakeTimers();
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('category tile grid', () => {
  it('gives every cell of a short last row the same box as the full rows', () => {
    const tiles = ['A', 'B', 'C', 'D', 'E'].map((label) =>
      createElement(CategoryTile, { key: label, label, icon: 'grid', onPress: () => undefined, style: { flex: 1 } }),
    );
    const r = render(<TileGrid columns={3}>{tiles}</TileGrid>);
    const cells = hostByTestId(r, 'tile-cell');
    expect(cells).toHaveLength(6);
    const first = flat(cells[0]);
    for (const cell of cells) expect(flat(cell)).toEqual(first);
    expect(first.flex).toBe(1);
    expect(first.padding ?? first.paddingHorizontal ?? 0).toBe(0);
    expect(first.borderWidth ?? 0).toBe(0);
  });
});

describe('account chip', () => {
  it('matches the date and time chips box and type', () => {
    seed();
    const r = render(
      <DateTimeChips date={new Date(2026, 5, 15, 12, 0)} onChange={() => undefined}>
        <AccountPickerChip value="primary" onChange={() => undefined} />
      </DateTimeChips>,
    );
    const buttons = r.root.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && !!n.props.style,
    );
    expect(buttons.length).toBe(3);
    const pick = (s: ReturnType<typeof flat>) => ({
      minHeight: s.minHeight,
      borderWidth: s.borderWidth,
      borderRadius: s.borderRadius,
      paddingHorizontal: s.paddingHorizontal,
    });
    const date = pick(flat(buttons[0]));
    for (const b of buttons) expect(pick(flat(b))).toEqual(date);
    const labels = r.root.findAllByType(Text).filter((n) => n.props.numberOfLines === 1);
    const sizes = new Set(labels.map((n) => StyleSheet.flatten(n.props.style).fontSize));
    expect(sizes.size).toBe(1);
  });

  it('sits in the date/time row inside the goal entry sheet', () => {
    seed();
    const r = render(
      createElement(GoalEntrySheet, { visible: true, goalId: 'g1', kind: 'deposit', onClose: () => undefined }),
    );
    const row = r.root.findByType(DateTimeChips);
    expect(row.findAll((n) => n.props.testID === 'goal-entry-account').length).toBeGreaterThan(0);
  });
});

describe('mark bought switch', () => {
  it.each(['dark', 'light'] as const)('has a visible thumb in %s', (theme) => {
    seed();
    useSettingsStore.setState({ themePreference: theme });
    const colors = theme === 'dark' ? darkColors : lightColors;
    const r = render(createElement(MarkBoughtSheet, { visible: true, goalId: 'g1', onClose: () => undefined }));
    const sw = r.root.findByType(Switch);
    for (const sheet of [colors.bgElevated, colors.bgSurface]) {
      expect(contrast(sw.props.thumbColor, sheet)).toBeGreaterThanOrEqual(3);
    }
    act(() => sw.props.onValueChange(false));
    const off = r.root.findByType(Switch);
    for (const sheet of [colors.bgElevated, colors.bgSurface]) {
      expect(contrast(off.props.thumbColor, sheet)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('segmented control label', () => {
  function selectedColor(r: ReactTestRenderer, label: string) {
    const node = r.root
      .findAll((n) => typeof n.type === 'string' && n.props.children === label)
      .find((n) => n.props.style);
    return StyleSheet.flatten(node!.props.style).color;
  }

  function setTheme(themePreference: 'dark' | 'light') {
    act(() => {
      useSettingsStore.setState({ themePreference });
      jest.advanceTimersByTime(50);
    });
  }

  it('settles to the on-thumb colour after toggles and theme changes', () => {
    mockReduceMotion = false;
    const options = [
      { key: 'expense', label: 'Expense' },
      { key: 'income', label: 'Income' },
    ];
    const el = (value: string) =>
      createElement(SegmentedUnderline<string>, { options, value, onChange: () => undefined });
    const r = render(el('expense'));
    act(() => r.update(el('income')));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(selectedColor(r, 'Income')).toBe(darkColors.bgPrimary);
    setTheme('light');
    expect(selectedColor(r, 'Income')).toBe(lightColors.bgPrimary);
    expect(selectedColor(r, 'Expense')).toBe(lightColors.textSecondary);
    act(() => r.update(el('expense')));
    setTheme('dark');
    act(() => r.update(el('income')));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(selectedColor(r, 'Income')).toBe(darkColors.bgPrimary);
  });
});

describe('time picker wheels', () => {
  it('keeps every wheel at a fixed width so they do not spread across the sheet', () => {
    const r = render(
      createElement(TimePickerSheet, {
        visible: true,
        date: new Date(2026, 5, 15, 23, 23),
        onSelect: () => undefined,
        onClose: () => undefined,
      }),
    );
    const wheels = r.root.findAllByType(FlatList);
    expect(wheels).toHaveLength(3);
    for (const w of wheels) {
      const s = StyleSheet.flatten(w.props.style);
      expect(s.flexGrow).toBe(0);
      expect(s.width).toBe(64);
    }
    const colon = r.root.findAll((n) => typeof n.type === 'string' && n.props.children === ':')[0];
    const cs = StyleSheet.flatten(colon.props.style);
    expect(cs.marginHorizontal).toBeGreaterThanOrEqual(spacing.sm);
  });
});

describe('text field label', () => {
  it('accepts a label style so forms can align it with their section labels', () => {
    const r = render(
      createElement(View, null, createElement(TextField, { label: 'Name', labelStyle: { marginHorizontal: spacing.xs } })),
    );
    const label = r.root.findAll((n) => typeof n.type === 'string' && n.props.children === 'Name')[0];
    expect(StyleSheet.flatten(label.props.style).marginHorizontal).toBe(spacing.xs);
  });
});
