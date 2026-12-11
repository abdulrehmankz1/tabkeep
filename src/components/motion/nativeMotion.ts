import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { motionBezier } from './tokens';

export const nativeEasing = Easing.bezier(...motionBezier);

const SETTLE_SLACK = 150;
const latest = new WeakMap<Animated.Value, number>();
let seq = 0;

export interface TimingOptions {
  duration: number;
  delay?: number;
  native?: boolean;
}

export function settleTo(value: Animated.Value, toValue: number): void {
  latest.set(value, ++seq);
  value.setValue(toValue);
}

export function guardAnimation(
  value: Animated.Value,
  toValue: number,
  animation: Animated.CompositeAnimation,
  settleAfter: number,
): () => void {
  const id = ++seq;
  latest.set(value, id);
  let finished = false;
  animation.start((result) => {
    if (result.finished) finished = true;
  });
  const timer = setTimeout(() => {
    if (!finished && latest.get(value) === id) value.setValue(toValue);
  }, settleAfter + SETTLE_SLACK);
  return () => {
    clearTimeout(timer);
    animation.stop();
  };
}

export function animateTo(
  value: Animated.Value,
  toValue: number,
  { duration, delay = 0, native = true }: TimingOptions,
): () => void {
  if (duration <= 0 && delay <= 0) {
    settleTo(value, toValue);
    return () => {};
  }
  const animation = Animated.timing(value, {
    toValue,
    duration,
    delay,
    easing: nativeEasing,
    useNativeDriver: native,
  });
  return guardAnimation(value, toValue, animation, delay + duration);
}

export function useAnimatedTarget(
  target: number,
  duration: number,
  reduceMotion: boolean,
  native: boolean,
): Animated.Value {
  const [value] = useState(() => new Animated.Value(target));
  useEffect(() => {
    if (reduceMotion) {
      settleTo(value, target);
      return;
    }
    return animateTo(value, target, { duration, native });
  }, [target, duration, reduceMotion, native, value]);
  return value;
}
