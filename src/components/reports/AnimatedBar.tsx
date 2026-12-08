import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { motion, useTheme } from '../../theme';

interface Props {
  fraction: number;
  color?: string;
  delay?: number;
  height?: number;
}

const EASE = Easing.bezier(...motion.easing);

export function AnimatedBar({ fraction, color, delay = 0, height = 10 }: Props) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, fraction));
  const progress = useSharedValue(reduceMotion ? clamped : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = clamped;
      return;
    }
    progress.value = withDelay(delay, withTiming(clamped, { duration: 700, easing: EASE }));
  }, [clamped, delay, progress, reduceMotion]);

  const fill = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
    minWidth: progress.value > 0 ? 4 : 0,
  }));

  return (
    <View style={[styles.track, { height, backgroundColor: colors.raised }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color ?? colors.textTertiary }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
