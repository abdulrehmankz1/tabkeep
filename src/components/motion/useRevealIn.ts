import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { motionBezier, motionDuration, staggerDelay } from './tokens';

const SHIFT = 10;
const easing = Easing.bezier(motionBezier[0], motionBezier[1], motionBezier[2], motionBezier[3]);

export function useRevealIn(index: number, enabled: boolean) {
  const [progress] = useState(() => new Animated.Value(enabled ? 0 : 1));

  useEffect(() => {
    if (!enabled) {
      progress.setValue(1);
      return;
    }
    const delay = staggerDelay(index);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: motionDuration.slow,
      delay,
      easing,
      useNativeDriver: true,
    });
    animation.start();
    const guard = setTimeout(() => progress.setValue(1), delay + motionDuration.slow + 400);
    return () => {
      clearTimeout(guard);
      animation.stop();
    };
  }, [enabled, index, progress]);

  return useMemo(
    () => ({
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [SHIFT, 0] }) }],
    }),
    [progress],
  );
}
