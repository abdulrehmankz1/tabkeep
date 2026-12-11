import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { isSystemReduceMotion } from './useSystemReduceMotion';

const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const MAX_ITEMS = 6;
const STEP = 35;

export interface NativeEntranceStyle {
  opacity: Animated.Value;
  transform: { translateY: Animated.AnimatedInterpolation<number> }[];
}

export function useNativeEntrance(
  count: number,
  { distance = 8, duration = 250 }: { distance?: number; duration?: number } = {},
): NativeEntranceStyle[] {
  const [values] = useState(() => {
    const start = isSystemReduceMotion() ? 1 : 0;
    return Array.from({ length: count }, () => new Animated.Value(start));
  });
  const [styles] = useState(() =>
    values.map((v) => ({
      opacity: v,
      transform: [
        { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
      ],
    })),
  );

  useEffect(() => {
    if (isSystemReduceMotion()) {
      values.forEach((v) => v.setValue(1));
      return;
    }
    const group = Animated.parallel(
      values.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          duration,
          delay: Math.min(i, MAX_ITEMS - 1) * STEP,
          easing: EASE,
          useNativeDriver: true,
        }),
      ),
    );
    group.start();
    return () => group.stop();
  }, [values, duration]);

  return styles;
}

export function useNativeShake(trigger: string | null): {
  transform: { translateX: Animated.Value }[];
} {
  const [x] = useState(() => new Animated.Value(0));
  const [style] = useState(() => ({ transform: [{ translateX: x }] }));

  useEffect(() => {
    if (!trigger || isSystemReduceMotion()) return;
    const step = (toValue: number) =>
      Animated.timing(x, { toValue, duration: 45, easing: Easing.linear, useNativeDriver: true });
    const seq = Animated.sequence([step(-6), step(6), step(-4), step(4), step(0)]);
    seq.start();
    return () => {
      seq.stop();
      x.setValue(0);
    };
  }, [trigger, x]);

  return style;
}
