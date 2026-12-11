import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { guardAnimation, nativeEasing } from './nativeMotion';
import { SHAKE_DISTANCE, SHAKE_STEP } from './tokens';

export function useShake(distance: number = SHAKE_DISTANCE) {
  const reduceMotion = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(0));
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const style = { transform: [{ translateX: offset }] };
  const shake = useCallback(() => {
    if (reduceMotion) return;
    stop.current?.();
    const step = (toValue: number) =>
      Animated.timing(offset, {
        toValue,
        duration: SHAKE_STEP,
        easing: nativeEasing,
        useNativeDriver: true,
      });
    stop.current = guardAnimation(
      offset,
      0,
      Animated.sequence([step(-distance), step(distance), step(-distance / 2), step(0)]),
      SHAKE_STEP * 4,
    );
  }, [distance, offset, reduceMotion]);
  return { style, shake };
}
