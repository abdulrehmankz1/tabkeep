import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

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
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/ui/BottomSheet', () => ({
  BottomSheet: ({ visible, children }: { visible: boolean; children: ReactNode }) =>
    visible ? children : null,
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../store/categoryActions', () => ({
  confirmDeleteCategory: jest.fn(),
  saveCustomCategory: jest.fn(),
}));
jest.mock('../store/useExpensesStore', () => {
  const state = { expenses: [] };
  return { useExpensesStore: (sel: (s: typeof state) => unknown) => sel(state) };
});
jest.mock('../store/useCategoriesStore', () => {
  const state = { customs: [] };
  return {
    useCategoriesStore: (sel: (s: typeof state) => unknown) => sel(state),
    useCategoryResolver: () => (c: string) => ({ label: c, icon: 'tag', color: '#888888', kind: 'builtin' }),
    useCustomCategories: () => [],
  };
});

import { CategoryGridSheet } from '../components/CategoryPicker';
import { CATEGORY_ICONS, CATEGORY_PALETTE } from '../lib/categories';
import { minTouchTarget, spacing } from '../theme';

const COLUMNS = 6;

function render(): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <CategoryGridSheet
        sheet={{ mode: 'editor', editing: null, fromGrid: false }}
        onSheetChange={jest.fn()}
        value="Food"
        onChange={jest.fn()}
      />,
    );
  });
  return r;
}

function grids(r: ReactTestRenderer): ReactTestInstance[] {
  return r.root.findAll(
    (n) =>
      typeof n.type === 'string' &&
      typeof n.props.onLayout === 'function' &&
      StyleSheet.flatten(n.props.style)?.flexWrap === 'wrap',
  );
}

function optionWidths(r: ReactTestRenderer, label: RegExp): number[] {
  return r.root
    .findAll((n) => typeof n.type === 'string' && label.test(String(n.props.accessibilityLabel)))
    .map((n) => StyleSheet.flatten(n.props.style).width as number);
}

describe('CategoryPicker editor grids', () => {
  it('size icon and colour cells from the measured grid width so six fill the row', () => {
    const r = render();
    const [iconGrid, colourGrid] = grids(r);
    expect(iconGrid).toBeDefined();
    expect(colourGrid).toBeDefined();
    expect(StyleSheet.flatten(iconGrid.props.style).gap).toBe(spacing.sm);

    const width = 340;
    act(() => {
      iconGrid.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 200 } } });
    });
    const expected = Math.floor((width - (COLUMNS - 1) * spacing.sm) / COLUMNS);
    expect(expected).toBe(50);
    expect(expected).toBeGreaterThanOrEqual(minTouchTarget);

    const icons = optionWidths(r, /icon/i);
    const colours = optionWidths(r, /colou?r/i);
    expect(icons).toHaveLength(CATEGORY_ICONS.length);
    expect(colours).toHaveLength(CATEGORY_PALETTE.length);
    for (const w of [...icons, ...colours]) expect(w).toBe(expected);

    const rowWidth = COLUMNS * expected + (COLUMNS - 1) * spacing.sm;
    expect(rowWidth).toBeLessThanOrEqual(width);
    expect(width - rowWidth).toBeLessThan(COLUMNS);
  });

  it('re-sizes when the measured width changes', () => {
    const r = render();
    const [, colourGrid] = grids(r);
    act(() => {
      colourGrid.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 120 } } });
    });
    const expected = Math.floor((400 - (COLUMNS - 1) * spacing.sm) / COLUMNS);
    for (const w of optionWidths(r, /colou?r/i)) expect(w).toBe(expected);
  });
});
