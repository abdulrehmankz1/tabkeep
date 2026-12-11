import { ComponentProps, useEffect, useMemo, useState } from 'react';
import { Animated, Easing } from 'react-native';

const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const GUARD_MS = 400;

export interface EnterOptions {
  duration?: number;
  delay?: number;
  distance?: number;
  fromScale?: number;
}

export function useEnterStyle(
  enabled: boolean,
  { duration = 200, delay = 0, distance = 0, fromScale = 1 }: EnterOptions = {},
) {
  const [progress] = useState(() => new Animated.Value(enabled ? 0 : 1));

  useEffect(() => {
    if (!enabled) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: EASE,
      useNativeDriver: true,
    });
    animation.start();
    const guard = setTimeout(() => progress.setValue(1), delay + duration + GUARD_MS);
    return () => {
      clearTimeout(guard);
      animation.stop();
      progress.setValue(1);
    };
  }, [enabled, duration, delay, progress]);

  return useMemo(() => {
    const transform: (
      | { translateY: Animated.AnimatedInterpolation<number> }
      | { scale: Animated.AnimatedInterpolation<number> }
    )[] = [];
    if (distance) {
      transform.push({
        translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }),
      });
    }
    if (fromScale !== 1) {
      transform.push({
        scale: progress.interpolate({ inputRange: [0, 1], outputRange: [fromScale, 1] }),
      });
    }
    return transform.length ? { opacity: progress, transform } : { opacity: progress };
  }, [progress, distance, fromScale]);
}

type EnterViewProps = ComponentProps<typeof Animated.View> &
  EnterOptions & {
    enabled?: boolean;
  };

export function EnterView({
  enabled = true,
  duration,
  delay,
  distance,
  fromScale,
  style,
  ...rest
}: EnterViewProps) {
  const motion = useEnterStyle(enabled, { duration, delay, distance, fromScale });
  return <Animated.View {...rest} style={[style, motion]} />;
}
