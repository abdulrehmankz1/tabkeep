import { act, create } from 'react-test-renderer';

const mockAddEntry = jest.fn().mockResolvedValue(undefined);
const mockUpdateEntry = jest.fn().mockResolvedValue(undefined);
const mockSafeBack = jest.fn();
let mockParams: Record<string, string> = {};
const mockPeople = [
  {
    id: 'p1',
    name: 'Areesh',
    entries: [{ id: 'e1', amount: 200000, direction: 'gave', note: 'Rent share', date: '2026-01-02', time: '5:10 PM', occurredAt: new Date(2026, 0, 2).getTime() }],
  },
];
let mockPick: ((id: string) => void) | undefined;
let mockPickerVisible = false;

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
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../lib/navGuard', () => ({ safeBack: () => mockSafeBack(), safeReplace: jest.fn(), safePush: jest.fn() }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/people/ViewingBadge', () => ({ ViewingBadge: () => null, badgeKind: () => 'none' }));
jest.mock('../components/NumericKeypad', () => ({
  KEY_HEIGHT: 56,
  KEY_HEIGHT_COMPACT: 48,
  NumericKeypad: function NumericKeypad() {
    return null;
  },
}));
jest.mock('../components/composer/PersonPickerSheet', () => ({
  PersonPickerSheet: (props: { visible: boolean; onPick: (id: string) => void }) => {
    mockPick = props.onPick;
    mockPickerVisible = props.visible;
    return null;
  },
}));
jest.mock('../store/usePeopleStore', () => {
  const state = {
    get people() {
      return mockPeople;
    },
    addEntry: (...a: unknown[]) => mockAddEntry(...a),
    updateEntry: (...a: unknown[]) => mockUpdateEntry(...a),
  };
  return { usePeopleStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

import AddTransaction from '../../app/add-transaction';

function setup() {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<AddTransaction />);
  });
  const buttons = () =>
    tree.root.findAll((n) => (n.props.accessibilityRole === 'button' || n.props.accessibilityRole === 'tab') && typeof n.props.onPress === 'function' && typeof n.type !== 'string');
  const save = () => buttons().filter((n) => /save/i.test(String(n.props.accessibilityLabel)))[0];
  const byLabel = (label: string | RegExp) =>
    buttons().find((n) => (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(String(n.props.accessibilityLabel))));
  return { tree, save, byLabel };
}

describe('Add udhaar entry composer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPick = undefined;
    mockPickerVisible = false;
  });

  it('opened from the Add sheet, Save stays disabled until a person is chosen', async () => {
    mockParams = { direction: 'gave', amount: '50000' };
    const { save, byLabel } = setup();
    expect(save().props.accessibilityLabel).toBe('Save');
    expect(save().props.disabled).toBe(true);
    const choose = byLabel('Choose person');
    expect(choose).toBeDefined();
    await act(async () => choose!.props.onPress());
    expect(mockPickerVisible).toBe(true);
    await act(async () => mockPick?.('p1'));
    expect(String(save().props.accessibilityLabel)).toMatch(/^Save .*500 · Areesh$/);
    await act(async () => {
      await save().props.onPress();
    });
    expect(mockAddEntry).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 50000, direction: 'gave' }));
    expect(mockSafeBack).toHaveBeenCalled();
  });

  it('with a person from the Person screen, the person is fixed and I got saves as received', async () => {
    mockParams = { personId: 'p1', direction: 'received', amount: '10000' };
    const { save, byLabel } = setup();
    expect(byLabel('Choose person')).toBeUndefined();
    expect(mockPick).toBeUndefined();
    await act(async () => {
      await save().props.onPress();
    });
    expect(mockAddEntry).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 10000, direction: 'received' }));
  });

  it('edit mode prefills the entry, switches direction from the chip and says Save changes', async () => {
    mockParams = { personId: 'p1', entryId: 'e1' };
    const { save, byLabel } = setup();
    expect(save().props.accessibilityLabel).toBe('Save changes');
    const chip = byLabel(/Tap to switch direction/);
    expect(chip).toBeDefined();
    await act(async () => chip!.props.onPress());
    await act(async () => {
      await save().props.onPress();
    });
    expect(mockUpdateEntry).toHaveBeenCalledWith('p1', 'e1', expect.objectContaining({ amount: 200000, direction: 'received', note: 'Rent share' }));
  });

  it('does not render preset amount chips', () => {
    mockParams = { direction: 'gave', amount: '50000' };
    const { tree, byLabel } = setup();
    expect(byLabel(/^Set amount to /)).toBeUndefined();
    expect(tree.root.findAll((n) => /^Set amount to /.test(String(n.props.accessibilityLabel)))).toHaveLength(0);
  });
});
