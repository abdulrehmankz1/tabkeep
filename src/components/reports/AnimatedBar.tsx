import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { motion, radius, useTheme } from '../../theme';

interface Props {
  fraction: number;
  color?: string;
  delay?: number;
  height?: number;
  trackColor?: string;
}

const EASE = Easing.bezier(...motion.easing);

export function AnimatedBar({ fraction, color, delay = 0, height = 10, trackColor }: Props) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, fraction));
  const [progress] = useState(() => new Animated.Value(reduceMotion ? clamped : 0));

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(clamped);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: clamped,
      duration: 250,
      delay,
      easing: EASE,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [clamped, delay, progress, reduceMotion]);

  const fill = {
    width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
    minWidth: clamped > 0 ? height : 0,
  };

  return (
    <View style={[styles.track, { height, backgroundColor: trackColor ?? colors.bgSurfaceAlt }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color ?? colors.textPrimary }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', borderRadius: radius.pill },
  fill: { height: '100%', borderRadius: radius.pill },
});
