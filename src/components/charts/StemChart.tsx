import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { motionDuration, motionEasing } from '../motion/tokens';
import { radius, spacing, textStyles, useTheme } from '../../theme';

export interface StemPoint {
  key: string;
  value: number;
  label: string;
}

export interface StemChartProps {
  points: readonly StemPoint[];
  todayIndex?: number;
  lastIndex?: number;
  selectedIndex?: number;
  onSelect?: (index: number) => void;
  height?: number;
  axisEvery?: number;
}

const HEADROOM = 14;
const MIN_STEM = 4;
const REST = 4;
const BAR_MAX_WIDTH = 10;
const STAGGER_STEP = 5;
const STAGGER_MAX = 150;
const PULSE_SCALE = 1.4;

function Stem({ height, color, delay, pulse }: { height: number; color: string; delay: number; pulse: boolean }) {
  const reduceMotion = useReducedMotion();
  const grown = useSharedValue(reduceMotion ? height : 0);
  const scale = useSharedValue(1);
  const firstRef = useRef(true);
  const pulsedRef = useRef(false);

  useEffect(() => {
    const wait = firstRef.current ? delay : 0;
    firstRef.current = false;
    grown.value = reduceMotion
      ? height
      : withDelay(wait, withTiming(height, { duration: motionDuration.slow, easing: motionEasing }));
  }, [height, delay, grown, reduceMotion]);

  useEffect(() => {
    if (!pulse || reduceMotion || pulsedRef.current) return;
    pulsedRef.current = true;
    scale.value = withDelay(
      delay + motionDuration.slow,
      withSequence(
        withTiming(PULSE_SCALE, { duration: motionDuration.fast, easing: motionEasing }),
        withTiming(1, { duration: motionDuration.base, easing: motionEasing }),
      ),
    );
  }, [pulse, reduceMotion, delay, scale]);

  const animated = useAnimatedStyle(() => ({ height: grown.value, transform: [{ scaleX: scale.value }] }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, animated]} />;
}

export function stemHeight(value: number, max: number, height: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(MIN_STEM, Math.round((value / max) * (height - HEADROOM)));
}

export function axisIndexes(count: number, every = 7): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i += every) out.push(i);
  return out;
}

export function StemChart({
  points,
  todayIndex = -1,
  lastIndex,
  selectedIndex,
  onSelect,
  height = 128,
  axisEvery = 7,
}: StemChartProps) {
  const colors = useTheme();
  const n = points.length;
  const last = lastIndex ?? n - 1;
  const max = points.reduce((m, p, i) => (i <= last ? Math.max(m, p.value) : m), 0);

  return (
    <View>
      <View style={[styles.plot, { height }]}>
        {points.map((p, i) => {
          const future = i > last;
          const isToday = i === todayIndex;
          const isSelected = i === selectedIndex;
          const h = future ? 0 : stemHeight(p.value, max, height);
          const strong = isToday || isSelected;
          return (
            <Pressable
              key={p.key}
              style={[styles.slot, isSelected && !future && { backgroundColor: colors.bgSurfaceAlt }]}
              disabled={future || !onSelect}
              onPress={() => onSelect?.(i)}
              accessible={!future}
              importantForAccessibility={future ? 'no-hide-descendants' : 'yes'}
              accessibilityElementsHidden={future}
              accessibilityRole="button"
              accessibilityLabel={p.label}
              accessibilityState={{ selected: isSelected }}
            >
              {future ? null : (
                <Stem
                  height={h === 0 ? REST : h}
                  color={h === 0 ? colors.border : strong ? colors.textPrimary : colors.textTertiary}
                  delay={Math.min(i * STAGGER_STEP, STAGGER_MAX)}
                  pulse={isToday}
                />
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.axis}>
        {axisIndexes(n, axisEvery).map((i) => (
          <Text
            key={i}
            style={[styles.axisText, { left: `${((i + 0.5) / n) * 100}%`, color: colors.textTertiary }]}
            maxFontSizeMultiplier={1}
          >
            {i + 1}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { flexDirection: 'row', alignItems: 'stretch' },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', borderRadius: radius.xs },
  bar: { width: '64%', maxWidth: BAR_MAX_WIDTH, borderRadius: radius.pill },
  axis: { height: textStyles.meta.lineHeight, marginTop: spacing.sm },
  axisText: { ...textStyles.meta, position: 'absolute', top: 0, width: 28, marginLeft: -14, textAlign: 'center' },
});
