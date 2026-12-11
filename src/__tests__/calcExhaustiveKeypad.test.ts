import { createElement } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';
import { NumericKeypad } from '../components/NumericKeypad';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    Easing: { bezier: () => ({}) },
    useAnimatedStyle: (fn: () => object) => fn(),
    useReducedMotion: () => true,
    useSharedValue: (v: number) => ({ get: () => v, set: () => {} }),
    withSpring: (v: number) => v,
    withTiming: (v: number) => v,
    withSequence: (...a: unknown[]) => a[a.length - 1],
  };
});
jest.mock('lucide-react-native', () => ({ Delete: () => null }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../i18n', () => ({ useT: () => (key: string) => key }));

function setup(showOperators?: boolean) {
  const onKeyPress = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(createElement(NumericKeypad, { onKeyPress, showOperators }));
  });
  const queryByLabelText = (label: string): ReactTestInstance | null => {
    const found = tree.root.findAll(
      (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function' && typeof n.type !== 'string',
    );
    return found[0] ?? null;
  };
  const getByLabelText = (label: string) => {
    const node = queryByLabelText(label);
    if (!node) throw new Error(`no key ${label}`);
    return node;
  };
  return { onKeyPress, getByLabelText, queryByLabelText };
}

const fireEvent = Object.assign(
  (node: ReactTestInstance, event: 'longPress') => act(() => node.props.onLongPress()),
  { press: (node: ReactTestInstance) => act(() => node.props.onPress()) },
);

const LABELS: [string, string][] = [
  ['0', '0'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['4', '4'],
  ['5', '5'],
  ['6', '6'],
  ['7', '7'],
  ['8', '8'],
  ['9', '9'],
  ['keypad.decimal', '.'],
  ['keypad.plus', '+'],
  ['keypad.minus', '-'],
  ['keypad.times', '×'],
  ['keypad.divide', '÷'],
  ['keypad.back', 'back'],
];

describe('NumericKeypad', () => {
  it.each(LABELS)('tapping %p sends %p', (label, key) => {
    const { onKeyPress, getByLabelText } = setup();
    fireEvent.press(getByLabelText(label));
    expect(onKeyPress).toHaveBeenCalledTimes(1);
    expect(onKeyPress).toHaveBeenCalledWith(key);
  });

  it('long-pressing backspace sends a single "clear"', () => {
    const { onKeyPress, getByLabelText } = setup();
    fireEvent(getByLabelText('keypad.back'), 'longPress');
    expect(onKeyPress.mock.calls).toEqual([['clear']]);
  });

  it.each(LABELS.filter(([, key]) => key !== 'back'))(
    'a slow (long) press on %p is not swallowed (regression)',
    (label) => {
      const { getByLabelText } = setup();
      expect(getByLabelText(label).props.onLongPress).toBeUndefined();
    },
  );

  it('hides operator keys when showOperators is false', () => {
    const { queryByLabelText } = setup(false);
    for (const label of ['keypad.plus', 'keypad.minus', 'keypad.times', 'keypad.divide']) {
      expect(queryByLabelText(label)).toBeNull();
    }
    expect(queryByLabelText('5')).not.toBeNull();
  });

  it('never sends "=" (the sheet keypad has no equals key)', () => {
    const { onKeyPress, getByLabelText } = setup();
    for (const [label] of LABELS) fireEvent.press(getByLabelText(label));
    expect(onKeyPress.mock.calls.map((c) => c[0])).not.toContain('=');
  });
});
