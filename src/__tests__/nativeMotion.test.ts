jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));

import { Animated } from 'react-native';
import { animateTo, guardAnimation, settleTo } from '../components/motion/nativeMotion';

function stuck(): Animated.CompositeAnimation {
  return { start: () => {}, stop: () => {}, reset: () => {} };
}

function read(value: Animated.Value): number {
  return (value as unknown as { __getValue: () => number }).__getValue();
}

describe('nativeMotion', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('settles instantly when duration is zero', () => {
    const value = new Animated.Value(0);
    animateTo(value, 1, { duration: 0 });
    expect(read(value)).toBe(1);
  });

  it('forces the target when an animation never finishes', () => {
    const value = new Animated.Value(0);
    guardAnimation(value, 1, stuck(), 200);
    expect(read(value)).toBe(0);
    jest.advanceTimersByTime(400);
    expect(read(value)).toBe(1);
  });

  it('does not override a newer target', () => {
    const value = new Animated.Value(0);
    guardAnimation(value, 1, stuck(), 200);
    settleTo(value, 0.5);
    jest.advanceTimersByTime(400);
    expect(read(value)).toBe(0.5);
  });

  it('clears the fallback when stopped', () => {
    const value = new Animated.Value(0);
    const stop = guardAnimation(value, 1, stuck(), 200);
    stop();
    jest.advanceTimersByTime(400);
    expect(read(value)).toBe(0);
  });
});
