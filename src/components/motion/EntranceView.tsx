import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleProp, ViewProps, ViewStyle } from 'react-native';
import { motionBezier } from './tokens';

const easing = Easing.bezier(motionBezier[0], motionBezier[1], motionBezier[2], motionBezier[3]);

export interface EntranceOptions {
  enabled: boolean;
  duration?: number;
  delay?: number;
  translateX?: number;
  translateY?: number;
  scale?: number;
}

export function useEntrance({
  enabled,
  duration = 200,
  delay = 0,
  translateX = 0,
  translateY = 0,
  scale = 1,
}: EntranceOptions) {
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
      easing,
      useNativeDriver: true,
    });
    animation.start();
    const guard = setTimeout(() => progress.setValue(1), delay + duration + 400);
    return () => {
      clearTimeout(guard);
      animation.stop();
      progress.setValue(1);
    };
  }, [enabled, duration, delay, progress]);

  return useMemo(() => {
    const transform: ({ translateX: Animated.AnimatedInterpolation<number> } | { translateY: Animated.AnimatedInterpolation<number> } | { scale: Animated.AnimatedInterpolation<number> })[] = [];
    if (translateX) transform.push({ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [translateX, 0] }) });
    if (translateY) transform.push({ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [translateY, 0] }) });
    if (scale !== 1) transform.push({ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [scale, 1] }) });
    return transform.length ? { opacity: progress, transform } : { opacity: progress };
  }, [progress, translateX, translateY, scale]);
}

interface EntranceViewProps extends EntranceOptions, Omit<ViewProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function EntranceView({
  enabled,
  duration,
  delay,
  translateX,
  translateY,
  scale,
  style,
  children,
  ...rest
}: EntranceViewProps) {
  const motion = useEntrance({ enabled, duration, delay, translateX, translateY, scale });
  return (
    <Animated.View {...rest} style={[style, motion]}>
      {children}
    </Animated.View>
  );
}
