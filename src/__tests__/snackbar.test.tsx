import { createElement } from 'react';
import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('expo-router', () => ({ useSegments: () => ['(tabs)'] }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));

import { Snackbar, snackbarBottom } from '../components/ui/Snackbar';
import { SNACKBAR_DURATION, showUndo, useSnackbarStore } from '../store/useSnackbarStore';
import { navLayout, spacing } from '../theme';

const store = () => useSnackbarStore.getState();

beforeEach(() => {
  jest.useFakeTimers();
  act(() => store().hide());
});
afterEach(() => jest.useRealTimers());

describe('useSnackbarStore', () => {
  it('shows a snackbar and hides it after the default 6 s', () => {
    const onFinal = jest.fn();
    store().show({ message: 'Expense moved to bin', actionLabel: 'Undo', onAction: jest.fn(), onFinal });
    expect(store().current?.message).toBe('Expense moved to bin');
    expect(SNACKBAR_DURATION).toBe(6000);
    jest.advanceTimersByTime(5999);
    expect(store().current).not.toBeNull();
    jest.advanceTimersByTime(1);
    expect(store().current).toBeNull();
    expect(onFinal).toHaveBeenCalledTimes(1);
  });

  it('respects a custom duration', () => {
    store().show({ message: 'x', duration: 1000 });
    jest.advanceTimersByTime(1000);
    expect(store().current).toBeNull();
  });

  it('a new snackbar replaces the current one and finalises the previous action', () => {
    const firstFinal = jest.fn();
    const firstUndo = jest.fn();
    store().show({ message: 'first', onAction: firstUndo, onFinal: firstFinal });
    store().show({ message: 'second', onAction: jest.fn() });
    expect(store().current?.message).toBe('second');
    expect(firstFinal).toHaveBeenCalledTimes(1);
    expect(firstUndo).not.toHaveBeenCalled();
    jest.advanceTimersByTime(5000);
    expect(store().current?.message).toBe('second');
  });

  it('undo runs the callback once, hides, and does not finalise', async () => {
    const onUndo = jest.fn();
    const onFinal = jest.fn();
    showUndo('Entry deleted', onUndo, onFinal);
    expect(store().current?.actionLabel).toBe('Undo');
    store().action();
    store().action();
    await Promise.resolve();
    await Promise.resolve();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onFinal).not.toHaveBeenCalled();
    expect(store().current).toBeNull();
    jest.advanceTimersByTime(SNACKBAR_DURATION);
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('a stale timer cannot hide a newer snackbar', () => {
    const id = store().show({ message: 'old' });
    store().show({ message: 'new' });
    store().hide(id);
    expect(store().current?.message).toBe('new');
  });
});

describe('Snackbar', () => {
  function render(): ReactTestRenderer {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(createElement(Snackbar));
    });
    return r;
  }

  it('renders nothing when idle', () => {
    expect(render().toJSON()).toBeNull();
  });

  it('renders the message on two lines max and a single-line Undo action', () => {
    const r = render();
    const onUndo = jest.fn();
    act(() => {
      showUndo('Expense moved to bin', onUndo);
    });
    const texts = r.root.findAllByType(Text);
    const message = texts.find((n) => n.props.children === 'Expense moved to bin')!;
    const undo = texts.find((n) => n.props.children === 'Undo')!;
    expect(message.props.numberOfLines).toBe(2);
    expect(undo.props.numberOfLines).toBe(1);
    const live = r.root.findAll((n) => n.props.accessibilityLiveRegion === 'polite');
    expect(live.length).toBeGreaterThan(0);
    const button = r.root.find((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
    expect(button.props.accessibilityLabel).toContain('Expense moved to bin');
    act(() => button.props.onPress());
    expect(store().current).toBeNull();
  });

  it('sits above the tab bar and FAB on tab screens, near the bottom inset elsewhere', () => {
    expect(snackbarBottom(24, true, 0)).toBe(24 + navLayout.barHeight + navLayout.fabLift + spacing.sm);
    expect(snackbarBottom(24, false, 0)).toBe(24 + spacing.md);
    expect(snackbarBottom(24, true, 300)).toBe(300 + spacing.sm);
  });
});
