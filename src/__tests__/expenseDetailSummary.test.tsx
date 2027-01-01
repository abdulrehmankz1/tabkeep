import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

let mockParams: Record<string, string> = { id: 'x1' };
const LONG_NOTE =
  'Dinner with the whole family at the new place near the market, shared the bill and paid for dessert too';
const mockExpenses = [
  { id: 'x1', note: 'Lunch with Ali', amount: -120000, category: 'Food', date: '2026-01-02', time: '1:15 PM', source: 'manual', occurredAt: new Date(2026, 0, 2).getTime() },
  { id: 'x2', note: '   ', amount: -50000, category: 'Bills', date: '2026-01-03', time: '9:00 AM', source: 'manual', occurredAt: new Date(2026, 0, 3).getTime() },
  { id: 'x3', note: LONG_NOTE, amount: -990000, category: 'Food', date: '2026-01-04', time: '8:30 PM', source: 'ocr', occurredAt: new Date(2026, 0, 4).getTime() },
];

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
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
jest.mock('../components/icons', () => ({
  Icon: function Icon() {
    return null;
  },
}));
jest.mock('../components/SyncStatusPill', () => ({
  SyncStatusPill: () => null,
  SyncDot: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('../components/ShareCapture', () => ({
  ShareCaptureHost: () => null,
  useShareCapture: () => ({ cardRef: { current: null }, mounted: false, onLayout: jest.fn(), capture: jest.fn() }),
}));
jest.mock('../components/ExpenseShareCard', () => ({ ExpenseShareCard: () => null }));
jest.mock('../lib/expenseReceiptPdf', () => ({ shareExpensePdf: jest.fn() }));
jest.mock('../lib/shareFile', () => ({ shareImageFile: jest.fn(), showShareError: jest.fn() }));
jest.mock('../lib/navGuard', () => ({ safeBack: jest.fn(), safeReplace: jest.fn(), safePush: jest.fn() }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../store/useCategoriesStore', () => ({
  useCategoryResolver: () => (c: string) => ({ label: c, icon: 'tag', color: '#888888', kind: 'builtin' }),
}));
jest.mock('../store/useExpensesStore', () => {
  const state = {
    get expenses() {
      return mockExpenses;
    },
  };
  return {
    useExpensesStore: (sel: (s: typeof state) => unknown) => sel(state),
    confirmMoveToBin: jest.fn(),
  };
});

jest.mock('../store/useAccountsStore', () => {
  const state = {
    accounts: [{ id: 'primary', name: 'Primary', isDefault: true, archived: false }],
    links: new Map(),
  };
  return { useAccountsStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

jest.mock('../store/usePeopleStore', () => {
  const state = { people: [] };
  return { usePeopleStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

import ExpenseDetail from '../../app/expense/[id]';

function render(): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<ExpenseDetail />);
  });
  return r;
}

function host(r: ReactTestRenderer, testID: string) {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID)[0];
}

function textOf(node: ReactTestInstance): string {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
}

function texts(node: ReactTestInstance): string[] {
  return node.findAll((n) => (n.type as unknown) === 'Text').map(textOf);
}

function noteRow(r: ReactTestRenderer) {
  return r.root.findAll(
    (n) => typeof n.type === 'string' && /^Note, /.test(String(n.props.accessibilityLabel)),
  )[0];
}

describe('Expense detail compact summary', () => {
  it('renders the compact summary with a category badge, label, date · time and the amount', () => {
    mockParams = { id: 'x1' };
    const r = render();
    const summary = host(r, 'expense-summary');
    expect(summary).toBeDefined();
    expect(host(r, 'expense-summary-badge')).toBeDefined();
    const icons = host(r, 'expense-summary-badge').findAll((n) => (n.type as { name?: string }).name === 'Icon');
    expect(icons[0].props.name).toBe('tag');
    const lines = texts(summary);
    expect(lines).toContain('Food');
    expect(lines.some((s) => / · 1:15 PM$/.test(s))).toBe(true);
    expect(lines.some((s) => /1,200/.test(s))).toBe(true);
  });

  it('shows no supporting note text inside the summary card', () => {
    mockParams = { id: 'x1' };
    const r = render();
    expect(texts(host(r, 'expense-summary'))).not.toContain('Lunch with Ali');
  });

  it('shows a Note row in the details card only when the expense has a note', () => {
    mockParams = { id: 'x1' };
    const withNote = render();
    expect(noteRow(withNote)).toBeDefined();
    expect(texts(noteRow(withNote))).toContain('Lunch with Ali');

    mockParams = { id: 'x2' };
    const blank = render();
    expect(host(blank, 'expense-summary')).toBeDefined();
    expect(noteRow(blank)).toBeUndefined();
  });

  it('lets a long note wrap instead of truncating', () => {
    mockParams = { id: 'x3' };
    const r = render();
    const row = noteRow(r);
    expect(row).toBeDefined();
    const value = row.findAll((n) => (n.type as unknown) === 'Text' && textOf(n) === LONG_NOTE)[0];
    expect(value).toBeDefined();
    expect(value.props.numberOfLines).toBeUndefined();
  });
});
