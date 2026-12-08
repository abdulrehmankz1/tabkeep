import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { darkColors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

const TOTAL_MS = 2800;
const REDUCED_MS = 700;
const R = 36;
const STAGE = 240;
const MID = STAGE / 2;
const GAP_HALF = 0.26 * R;
const SHIFT = 0.382 * R;
const RULE_W = 1.236 * R;
const RULE_H = 0.2 * R;
const LIFT = 38;

const INK = '#121118';
const RED = '#FF939A';
const GREEN = '#6FD3A8';
const LAVENDER = '#B9ABFF';

function seg(t: number, a: number, b: number, easing: (x: number) => number) {
  'worklet';
  if (t <= a) return 0;
  if (t >= b) return 1;
  return easing((t - a) / (b - a));
}

const easeOut = Easing.out(Easing.cubic);
const easeInOut = Easing.inOut(Easing.cubic);
const easeBack = Easing.out(Easing.back(1.4));

export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  const duration = reduced ? REDUCED_MS : TOTAL_MS;

  useEffect(() => {
    t.value = withTiming(1, { duration, easing: Easing.linear });
    const id = setTimeout(onDone, duration + 60);
    return () => clearTimeout(id);
  }, [duration, onDone, t]);

  const rootStyle = useAnimatedStyle(() => {
    const out = seg(t.value, 0.86, 1, easeInOut);
    return { opacity: 1 - out, transform: [{ scale: 1 + out * 0.06 }] };
  });

  const topStyle = useAnimatedStyle(() => {
    const s = reduced ? 1 : seg(t.value, 0.16, 0.42, easeBack);
    return {
      backgroundColor: interpolateColor(s, [0, 1], [RED, LAVENDER]),
      transform: [{ translateX: -SHIFT * (1 - s) }, { translateY: -GAP_HALF * (1 - s) }],
    };
  });

  const bottomStyle = useAnimatedStyle(() => {
    const s = reduced ? 1 : seg(t.value, 0.16, 0.42, easeBack);
    return {
      backgroundColor: interpolateColor(s, [0, 1], [GREEN, LAVENDER]),
      transform: [{ translateX: SHIFT * (1 - s) }, { translateY: GAP_HALF * (1 - s) }],
    };
  });

  const ruleStyle = useAnimatedStyle(() => {
    const s = reduced ? 1 : seg(t.value, 0.12, 0.34, easeInOut);
    return { opacity: 1 - s, transform: [{ scaleX: 1 - s }] };
  });

  const markStyle = useAnimatedStyle(() => {
    const pop = reduced ? 0 : seg(t.value, 0.36, 0.5, easeOut) - seg(t.value, 0.5, 0.62, easeOut);
    const lift = seg(t.value, 0.5, 0.7, easeInOut);
    return { transform: [{ translateY: -LIFT * lift }, { scale: 1 + 0.12 * pop }] };
  });

  const ringStyle = useAnimatedStyle(() => {
    const p = reduced ? 1 : seg(t.value, 0.4, 0.7, easeOut);
    return { opacity: p === 0 || p === 1 ? 0 : 0.55 * (1 - p), transform: [{ scale: 1 + 1.7 * p }] };
  });

  const wordStyle = useAnimatedStyle(() => {
    const p = seg(t.value, reduced ? 0.1 : 0.52, reduced ? 0.6 : 0.72, easeOut);
    return { opacity: p, transform: [{ translateY: 16 * (1 - p) }] };
  });

  const tagStyle = useAnimatedStyle(() => {
    const p = seg(t.value, reduced ? 0.2 : 0.62, reduced ? 0.7 : 0.8, easeOut);
    return { opacity: p, transform: [{ translateY: 10 * (1 - p) }] };
  });

  const lineStyle = useAnimatedStyle(() => {
    const p = seg(t.value, 0.68, 0.84, easeInOut);
    return { opacity: 0.9 * p, transform: [{ scaleX: p }] };
  });

  return (
    <Animated.View
      style={[styles.root, rootStyle]}
      pointerEvents="auto"
      accessible
      accessibilityLabel="TabKeep"
    >
      <View style={styles.stage}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View style={[StyleSheet.absoluteFill, markStyle]}>
          <Animated.View style={[styles.top, topStyle]} />
          <Animated.View style={[styles.bottom, bottomStyle]} />
          <Animated.View style={[styles.rule, ruleStyle]} />
        </Animated.View>
        <Animated.Text style={[styles.word, wordStyle]}>TabKeep</Animated.Text>
        <Animated.View style={[styles.ledgerLine, lineStyle]} />
        <Animated.Text style={[styles.tag, tagStyle]}>Every tab, settled.</Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: INK,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  stage: {
    width: STAGE,
    height: STAGE,
    marginTop: -20,
  },
  top: {
    position: 'absolute',
    left: MID - R,
    top: MID - R,
    width: 2 * R,
    height: R,
    borderTopLeftRadius: R,
    borderTopRightRadius: R,
  },
  bottom: {
    position: 'absolute',
    left: MID - R,
    top: MID,
    width: 2 * R,
    height: R,
    borderBottomLeftRadius: R,
    borderBottomRightRadius: R,
  },
  rule: {
    position: 'absolute',
    left: MID - RULE_W / 2,
    top: MID - RULE_H / 2,
    width: RULE_W,
    height: RULE_H,
    backgroundColor: LAVENDER,
  },
  ring: {
    position: 'absolute',
    left: MID - R,
    top: MID - R,
    width: 2 * R,
    height: 2 * R,
    borderRadius: R,
    borderWidth: 2,
    borderColor: LAVENDER,
  },
  word: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: MID + R + 14,
    textAlign: 'center',
    color: darkColors.textPrimary,
    fontFamily: fontFamily.headingBold,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.6,
  },
  ledgerLine: {
    position: 'absolute',
    left: MID - 46,
    top: MID + R + 62,
    width: 92,
    height: 2,
    backgroundColor: '#C4727A',
  },
  tag: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: MID + R + 74,
    textAlign: 'center',
    color: darkColors.textSecondary,
    fontFamily: fontFamily.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.4,
  },
});
