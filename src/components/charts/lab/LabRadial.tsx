import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { haptics } from '../../../lib/haptics';
import { borderWidth, controlHeight, minTouchTarget, radius, spacing, useTheme } from '../../../theme';
import { motionEasing } from '../../motion/tokens';
import { AppText } from '../../ui/AppText';
import { Card } from '../../ui/Card';
import type { CategorySplitItem } from '../CategorySplit';
import { useCardSurface, useChartTone } from '../surface';

export interface LabRadialProps {
  items: readonly CategorySplitItem[];
  totalText: string;
  onSelect?: (key: string) => void;
}

const MAX_RINGS = 8;
const SIZE = 192;
const CENTER = SIZE / 2;
const HOLE_MIN = 40;
const PITCH_MAX = 16;
const STROKE_RATIO = 0.66;
const STROKE_MIN = 4;
const END_GAP = 3;
const DOT_ARC = 0.01;
const STAGGER = 0.08;
const REVEAL_DURATION = 400;
const REVEAL_SETTLE = 600;
const FOCUS_DURATION = 180;
const DIM_OPACITY = 0.2;
const CENTER_INSET = 6;
const ACCENT_WIDTH = 16;
const ACCENT_HEIGHT = 3;
const DOT = 8;
const FONT_SCALE_CAP = 1.3;
const SHRINK_FLOOR = 0.6;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function useMountReveal(duration: number, enabled: boolean): number {
  const [progress, setProgress] = useState(enabled ? 0 : 1);
  const doneRef = useRef(!enabled);

  useEffect(() => {
    if (!enabled || doneRef.current) return;
    let frame = 0;
    let start = 0;
    const finish = () => {
      doneRef.current = true;
      setProgress(1);
    };
    const tick = () => {
      if (start === 0) start = Date.now();
      const p = Math.min(1, (Date.now() - start) / duration);
      if (p >= 1) {
        finish();
        return;
      }
      setProgress(1 - Math.pow(1 - p, 3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const settle = setTimeout(() => {
      cancelAnimationFrame(frame);
      finish();
    }, duration + REVEAL_SETTLE);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [duration, enabled]);

  return enabled ? progress : 1;
}

interface RingProps {
  index: number;
  count: number;
  r: number;
  stroke: number;
  fraction: number;
  color: string;
  track: string;
  dimmed: boolean;
  duration: number;
  progress: number;
}

function Ring({ index, count, r, stroke, fraction, color, track, dimmed, duration, progress }: RingProps) {
  const dim = useSharedValue(1);
  const circumference = 2 * Math.PI * r;
  const full = fraction >= 1;
  const draw = full
    ? circumference
    : Math.min(circumference - stroke - END_GAP, Math.max(DOT_ARC, fraction * circumference - stroke));
  const startAngle = -90 + (full ? 0 : ((stroke / 2 / r) * 180) / Math.PI);

  useEffect(() => {
    dim.value = withTiming(dimmed ? DIM_OPACITY : 1, { duration, easing: motionEasing });
  }, [dim, dimmed, duration]);

  const local = Math.min(1, Math.max(0, progress * (1 + (count - 1) * STAGGER) - index * STAGGER));
  const animatedProps = useAnimatedProps(() => ({ opacity: dim.value }));

  return (
    <>
      <Circle cx={CENTER} cy={CENTER} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      {local > 0 ? (
        <AnimatedCircle
          cx={CENTER}
          cy={CENTER}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={[draw, circumference * 2]}
          strokeDashoffset={draw * (1 - local)}
          fill="none"
          transform={`rotate(${startAngle} ${CENTER} ${CENTER})`}
          animatedProps={animatedProps}
        />
      ) : null}
    </>
  );
}

export function LabRadial({ items, totalText, onSelect }: LabRadialProps) {
  const colors = useTheme();
  const surface = useCardSurface();
  const tone = useChartTone();
  const reduceMotion = useReducedMotion();
  const [focus, setFocus] = useState<{ key: string | null; lastKey: string | null }>({ key: null, lastKey: null });

  const rings = items.slice(0, MAX_RINGS);
  const count = rings.length;
  const total = rings.reduce((sum, it) => sum + Math.max(0, it.value), 0);
  const pitch = Math.min(PITCH_MAX, (CENTER - HOLE_MIN) / Math.max(1, count));
  const stroke = Math.max(STROKE_MIN, Math.round(pitch * STROKE_RATIO * 2) / 2);
  const outerR = CENTER - stroke / 2;
  const holeR = outerR - (count - 1) * pitch - stroke / 2;
  const centerWidth = Math.max(0, (holeR - CENTER_INSET) * 2);
  const centerVariant = count <= 4 ? 'numericLarge' : 'numericMedium';

  const activeIndex = focus.key === null ? -1 : rings.findIndex((it) => it.key === focus.key);
  const hasActive = activeIndex >= 0;
  const shownIndex = hasActive ? activeIndex : rings.findIndex((it) => it.key === focus.lastKey);
  const shown = shownIndex >= 0 ? rings[shownIndex] : null;
  const focusDuration = reduceMotion ? 0 : FOCUS_DURATION;

  const progress = useMountReveal(REVEAL_DURATION, !reduceMotion);
  const focused = useSharedValue(0);

  useEffect(() => {
    focused.value = withTiming(hasActive ? 1 : 0, { duration: focusDuration, easing: motionEasing });
  }, [focused, hasActive, focusDuration]);

  const totalStyle = useAnimatedStyle(() => ({
    opacity: 1 - focused.value,
    transform: [{ scale: 1 - focused.value * 0.06 }],
  }));
  const detailStyle = useAnimatedStyle(() => ({
    opacity: focused.value,
    transform: [{ scale: 0.94 + focused.value * 0.06 }],
  }));

  const toggle = (key: string | null) => {
    const next = key === null || key === focus.key ? null : key;
    if (next === null && focus.key === null) return;
    haptics.tap();
    setFocus({ key: next, lastKey: key ?? focus.key });
    if (next !== null) onSelect?.(next);
  };

  const onDialPress = (e: GestureResponderEvent) => {
    const distance = Math.hypot(e.nativeEvent.locationX - CENTER, e.nativeEvent.locationY - CENTER);
    if (distance > CENTER + stroke) return;
    if (distance < holeR - stroke / 2) {
      toggle(null);
      return;
    }
    const index = Math.min(count - 1, Math.max(0, Math.round((outerR - distance) / pitch)));
    const hit = rings[index];
    if (hit) toggle(hit.key);
  };

  if (count === 0) return null;

  return (
    <Card divided={false} style={[styles.card, surface]}>
      <Pressable onPress={onDialPress} accessible={false} style={styles.dial}>
        <View style={styles.dialInner}>
          <Svg width={SIZE} height={SIZE}>
            {rings.map((it, i) => (
              <Ring
                key={it.key}
                index={i}
                count={count}
                r={outerR - i * pitch}
                stroke={stroke}
                fraction={count === 1 ? 1 : total > 0 ? Math.max(0, it.value) / total : 0}
                color={tone(i)}
                track={colors.bgSurfaceAlt}
                dimmed={hasActive && i !== activeIndex}
                duration={focusDuration}
                progress={progress}
              />
            ))}
          </Svg>
          <Animated.View style={[styles.center, totalStyle]}>
            <View style={{ width: centerWidth, opacity: progress }}>
              <AppText
                variant={centerVariant}
                align="center"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={SHRINK_FLOOR}
                maxFontSizeMultiplier={FONT_SCALE_CAP}
                accessibilityElementsHidden={hasActive}
                importantForAccessibility={hasActive ? 'no' : 'auto'}
              >
                {totalText}
              </AppText>
            </View>
            <View style={[styles.accent, { backgroundColor: colors.accent, opacity: progress }]} />
          </Animated.View>
          <Animated.View style={[styles.center, detailStyle]}>
            {shown ? (
              <>
                <View style={{ width: centerWidth }}>
                  <AppText
                    variant={centerVariant}
                    align="center"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={SHRINK_FLOOR}
                    maxFontSizeMultiplier={FONT_SCALE_CAP}
                    accessibilityElementsHidden={!hasActive}
                    importantForAccessibility={hasActive ? 'auto' : 'no'}
                  >
                    {shown.percentText}
                  </AppText>
                  <AppText
                    variant="numericSmall"
                    tone="secondary"
                    align="center"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={SHRINK_FLOOR}
                    maxFontSizeMultiplier={FONT_SCALE_CAP}
                    accessibilityElementsHidden={!hasActive}
                    importantForAccessibility={hasActive ? 'auto' : 'no'}
                  >
                    {shown.amountText}
                  </AppText>
                </View>
                <View style={[styles.accent, { backgroundColor: tone(shownIndex) }]} />
              </>
            ) : null}
          </Animated.View>
        </View>
      </Pressable>
      <View style={[styles.legend, { opacity: progress }]}>
        {rings.map((it, i) => {
          const active = i === activeIndex;
          return (
            <Pressable
              key={it.key}
              onPress={() => toggle(it.key)}
              style={({ pressed }) => [styles.pillHit, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={it.accessibilityLabel ?? `${it.label}, ${it.amountText}, ${it.percentText}`}
            >
              <View
                style={[
                  styles.pill,
                  {
                    borderColor: active ? colors.textPrimary : colors.border,
                    backgroundColor: active ? colors.bgSurfaceAlt : colors.bgSurface,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: tone(i) }]} />
                <AppText variant="caption" style={styles.pillLabel}>
                  {it.label}
                </AppText>
                <AppText variant="numericSmall" tone={active ? undefined : 'secondary'}>
                  {it.percentText}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md },
  dial: { alignSelf: 'center', width: SIZE, height: SIZE },
  dialInner: { width: SIZE, height: SIZE, pointerEvents: 'none' },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  accent: { width: ACCENT_WIDTH, height: ACCENT_HEIGHT, borderRadius: radius.pill, marginTop: spacing.xs },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: spacing.sm,
    marginTop: spacing.stackGap,
  },
  pillHit: { minHeight: minTouchTarget, minWidth: minTouchTarget, maxWidth: '100%', justifyContent: 'center' },
  pill: {
    minHeight: controlHeight.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.stackGap,
    paddingVertical: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: borderWidth.hairline,
  },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill },
  pillLabel: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
