import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    Easing: { bezier: () => ({}) },
    useReducedMotion: () => true,
    useSharedValue: (v: number) => ({ value: v, get: () => v, set: () => undefined }),
    useAnimatedStyle: () => ({}),
    withTiming: (v: unknown) => v,
    withSpring: (v: unknown) => v,
  };
});
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/ui/BottomSheet', () => ({
  BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));
jest.mock('../store/useCategoriesStore', () => ({
  useCategoryResolver: () => (c: string) => ({ label: `L:${c}`, icon: 'tag', color: '#123456', kind: 'builtin' }),
}));

import { CategoryFilterDropdown } from '../components/CategoryFilterDropdown';

const { readSource } = require('./fixtures/readSource.cjs') as { readSource: (...parts: string[]) => string };

function render(value: string, onChange = jest.fn()) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <CategoryFilterDropdown value={value} categories={['All', 'Food', 'Rent']} onChange={onChange} />,
    );
  });
  return { tree, onChange };
}

const byId = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];

describe('CategoryFilterDropdown', () => {
  it('shows the current selection and opens an option list with the current one selected', () => {
    const { tree } = render('Food');
    const field = byId(tree, 'category-filter');
    expect(field.props.accessibilityLabel).toContain('L:Food');
    expect(byId(tree, 'category-filter-option-Rent')).toBeUndefined();
    act(() => field.props.onPress());
    expect(byId(tree, 'category-filter-option-All')).toBeDefined();
    expect(byId(tree, 'category-filter-option-Food').props.accessibilityState).toEqual({ selected: true });
    expect(byId(tree, 'category-filter-option-Rent').props.accessibilityState).toEqual({ selected: false });
  });

  it('falls back to all categories and reports a new selection then closes', () => {
    const { tree, onChange } = render('Missing');
    const texts = tree.root.findAllByType(Text).map((n) => n.props.children);
    expect(texts).toContain('All categories');
    act(() => byId(tree, 'category-filter').props.onPress());
    act(() => byId(tree, 'category-filter-option-Rent').props.onPress());
    expect(onChange).toHaveBeenCalledWith('Rent');
    expect(byId(tree, 'category-filter-option-Rent')).toBeUndefined();
  });

  it('pads option rows away from the card edge', () => {
    const { tree } = render('Food');
    act(() => byId(tree, 'category-filter').props.onPress());
    const row = byId(tree, 'category-filter-option-Rent');
    const style = row.props.style({ pressed: false });
    const flat = Object.assign({}, ...style.filter(Boolean));
    expect(flat.paddingHorizontal).toBeGreaterThan(0);
  });

  it('history screen uses the dropdown instead of a horizontal chip rail', () => {
    const src = readSource('app', 'history.tsx');
    expect(src).toContain('CategoryFilterDropdown');
    expect(src).not.toMatch(/horizontal|FilterPill/);
  });
});
