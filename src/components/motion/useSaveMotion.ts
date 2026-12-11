import { useCallback, useEffect, useRef } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { motionDuration, motionEasing } from './tokens';

export const SAVE_SUCCESS_HOLD_MS = 180;

export function useSaveMotion(enabled: boolean) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const wasEnabled = useRef(enabled);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (wasEnabled.current === enabled) return;
    wasEnabled.current = enabled;
    if (!enabled || reduceMotion) return;
    scale.set(
      withSequence(
        withTiming(1.02, { duration: 100, easing: motionEasing }),
        withTiming(1, { duration: motionDuration.fast, easing: motionEasing }),
      ),
    );
  }, [enabled, reduceMotion, scale]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const succeed = useCallback(
    (done: () => void) => {
      if (reduceMotion) {
        done();
        return;
      }
      scale.set(
        withSequence(
          withTiming(0.97, { duration: motionDuration.press - 30, easing: motionEasing }),
          withTiming(1, { duration: motionDuration.press, easing: motionEasing }),
        ),
      );
      timer.current = setTimeout(done, SAVE_SUCCESS_HOLD_MS);
    },
    [reduceMotion, scale],
  );

  return { style, succeed };
}
