import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated as RNAnimated, Easing, GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { haptics } from '../../../lib/haptics';
import {
  borderWidth,
  controlHeight,
  minTouchTarget,
  radius,
  spacing,
  useTheme,
} from '../../../theme';
import { EnterView } from '../../motion/EnterView';
import { animateTo, settleTo, useAnimatedTarget } from '../../motion/nativeMotion';
import { motionBezier } from '../../motion/tokens';
import { AppText } from '../../ui/AppText';
import { Card } from '../../ui/Card';
import type { CategorySplitItem } from '../CategorySplit';
import { useCardSurface, useChartTone } from '../surface';

export interface LabRibbonProps {
  items: readonly CategorySplitItem[];
  totalText: string;
  onSelect?: (key: string) => void;
  header?: ReactNode;
  footerLeft?: string;
  footerRight?: string;
}

const SEGMENT_HEIGHT = 52;
const SEGMENT_GAP = 3;
const SEGMENT_MIN = 12;
const SEGMENT_SELECTED_MIN = 76;
const SEGMENT_INNER_RADIUS = 6;
const SEGMENT_TEXT_MIN = 60;
const HIT_MIN = 28;
const LIFT = 4;
const MARKER_HEIGHT = 4;
const MARKER_WIDTH = 16;
const MARKER_GAP = 6;
export const RIBBON_HEIGHT = LIFT + SEGMENT_HEIGHT + MARKER_GAP + MARKER_HEIGHT;
const DIM = 0.6;
const TRACK_HEIGHT = 6;
const DOT = 10;
const CHIP_DOT = 8;
const CHIP_MAX_WIDTH = 220;
const REVEAL_DURATION = 380;
const REVEAL_GUARD = 240;
const SELECT_DURATION = 240;
const READOUT_DURATION = 200;
const READOUT_SHIFT = 6;
const EASE = Easing.bezier(...motionBezier);

function ribbonWidths(values: readonly number[], width: number, selected: number): number[] {
  const n = values.length;
  if (n === 0 || width <= 0) return [];
  const avail = Math.max(0, width - SEGMENT_GAP * (n - 1));
  const total = values.reduce((a, v) => a + Math.max(0, v), 0);
  const shares = values.map((v) => (total > 0 ? Math.max(0, v) / total : 1 / n));
  const floor = Math.min(SEGMENT_MIN, avail / n);
  const mins = values.map((_, i) =>
    i === selected
      ? Math.max(floor, Math.min(SEGMENT_SELECTED_MIN, avail - floor * (n - 1)))
      : floor,
  );
  const pinned = values.map(() => false);
  let out = mins.slice();
  for (let pass = 0; pass <= n; pass++) {
    let rest = avail;
    let pool = 0;
    let open = 0;
    for (let i = 0; i < n; i++) {
      if (pinned[i]) rest -= mins[i];
      else {
        pool += shares[i];
        open += 1;
      }
    }
    out = shares.map((s, i) => {
      if (pinned[i]) return mins[i];
      return pool > 0 ? (s / pool) * rest : rest / Math.max(1, open);
    });
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (!pinned[i] && out[i] < mins[i]) {
        pinned[i] = true;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return out;
}

function segmentAt(x: number, widths: readonly number[]): number {
  let start = 0;
  let best = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  widths.forEach((w, i) => {
    const pad = Math.max(0, (HIT_MIN - w) / 2);
    const lo = start - pad;
    const hi = start + w + pad;
    const distance = x < lo ? lo - x : x > hi ? x - hi : 0;
    const score = distance * 1000 + w;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
    start += w + SEGMENT_GAP;
  });
  return best;
}

interface SegmentProps {
  width: number;
  color: string;
  textColor: string;
  markerColor: string;
  selected: boolean;
  dimmed: boolean;
  first: boolean;
  last: boolean;
  percentText: string;
  animate: boolean;
}

function Segment({
  width,
  color,
  textColor,
  markerColor,
  selected,
  dimmed,
  first,
  last,
  percentText,
  animate,
}: SegmentProps) {
  const w = useAnimatedTarget(width, SELECT_DURATION, !animate, false);
  const lift = useAnimatedTarget(selected ? 1 : 0, SELECT_DURATION, !animate, true);
  const fade = useAnimatedTarget(dimmed ? 1 : 0, SELECT_DURATION, !animate, true);

  const box = { width: w };
  const block = {
    opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 1 - DIM] }),
    transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] }) }],
  };
  const marker = { opacity: lift };

  return (
    <RNAnimated.View style={[styles.segmentBox, box]}>
      <RNAnimated.View
        style={[
          styles.segment,
          first && styles.segmentFirst,
          last && styles.segmentLast,
          { backgroundColor: color },
          block,
        ]}
      >
        {width >= SEGMENT_TEXT_MIN ? (
          <AppText variant="meta" color={textColor} numberOfLines={1}>
            {percentText}
          </AppText>
        ) : null}
      </RNAnimated.View>
      <RNAnimated.View style={[styles.marker, { backgroundColor: markerColor }, marker]} />
    </RNAnimated.View>
  );
}

interface ReadoutProps {
  item: CategorySplitItem;
  rankText: string;
  share: number;
  color: string;
  totalText: string;
  animate: boolean;
  reveal: RNAnimated.Value;
}

function Readout({ item, rankText, share, color, totalText, animate, reveal }: ReadoutProps) {
  const colors = useTheme();
  const [enter] = useState(() => new RNAnimated.Value(1));
  const [fill] = useState(() => new RNAnimated.Value(share));
  const shownKey = useRef(item.key);

  useEffect(() => {
    if (shownKey.current === item.key) return;
    shownKey.current = item.key;
    if (!animate) {
      settleTo(enter, 1);
      return;
    }
    enter.setValue(0);
    const stop = animateTo(enter, 1, { duration: READOUT_DURATION });
    const timer = setTimeout(() => enter.setValue(1), READOUT_DURATION + REVEAL_GUARD);
    return () => {
      clearTimeout(timer);
      stop();
      enter.setValue(1);
    };
  }, [animate, enter, item.key]);

  useEffect(() => {
    if (!animate) {
      fill.setValue(share);
      return;
    }
    const anim = RNAnimated.timing(fill, {
      toValue: share,
      duration: SELECT_DURATION,
      easing: EASE,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [animate, fill, share]);

  const enterStyle = {
    opacity: enter,
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [READOUT_SHIFT, 0] }) },
    ],
  };
  const fillStyle = {
    width: RNAnimated.multiply(fill, reveal).interpolate({
      inputRange: [0, 0.02, 1],
      outputRange: ['2%', '2%', '100%'],
      extrapolate: 'clamp',
    }),
  };

  const press = item.onPress;

  return (
    <Pressable
      onPress={
        press
          ? () => {
              haptics.tap();
              press();
            }
          : undefined
      }
      disabled={!press}
      style={({ pressed }) => [
        styles.readout,
        { backgroundColor: colors.bgSurfaceAlt },
        pressed && styles.pressed,
      ]}
      accessibilityRole={press ? 'button' : 'text'}
      accessibilityLabel={`${item.accessibilityLabel ?? `${item.label}, ${item.amountText}, ${item.percentText}`}, ${totalText}`}
    >
      <EnterView enabled={animate} duration={REVEAL_DURATION}>
        <RNAnimated.View style={enterStyle}>
          <View style={styles.readoutHead}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <AppText variant="bodyMedium" style={styles.readoutLabel}>
              {item.label}
            </AppText>
            <AppText variant="meta" tone="tertiary">
              {rankText}
            </AppText>
          </View>
          <AppText
            variant="numericLarge"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={styles.amount}
          >
            {item.amountText}
          </AppText>
          <View style={styles.shareRow}>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <RNAnimated.View style={[styles.fill, { backgroundColor: color }, fillStyle]} />
            </View>
            <AppText variant="numericMedium">{item.percentText}</AppText>
          </View>
          <AppText variant="meta" tone="tertiary" style={styles.totalText}>
            {totalText}
          </AppText>
        </RNAnimated.View>
      </EnterView>
    </Pressable>
  );
}

export function LabRibbon({
  items,
  totalText,
  onSelect,
  header,
  footerLeft,
  footerRight,
}: LabRibbonProps) {
  const colors = useTheme();
  const surface = useCardSurface();
  const tone = useChartTone();
  const reduceMotion = useReducedMotion();
  const animate = !reduceMotion;
  const [width, setWidth] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [reveal] = useState(() => new RNAnimated.Value(reduceMotion ? 1 : 0));
  const measured = width > 0;

  useEffect(() => {
    if (reduceMotion) {
      reveal.setValue(1);
      return;
    }
    const anim = RNAnimated.timing(reveal, {
      toValue: 1,
      duration: REVEAL_DURATION,
      easing: EASE,
      useNativeDriver: false,
    });
    if (measured) anim.start();
    const timer = setTimeout(() => {
      anim.stop();
      reveal.setValue(1);
    }, REVEAL_DURATION + REVEAL_GUARD);
    return () => {
      clearTimeout(timer);
      anim.stop();
    };
  }, [measured, reduceMotion, reveal]);

  const clip = { width: reveal.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) };

  const footer =
    footerLeft || footerRight ? (
      <View style={styles.footer}>
        <AppText variant="meta" tone="tertiary" style={styles.footerText}>
          {footerLeft ?? ''}
        </AppText>
        <AppText variant="meta" tone="tertiary" style={[styles.footerText, styles.footerEnd]}>
          {footerRight ?? ''}
        </AppText>
      </View>
    ) : null;

  if (items.length === 0) {
    if (!header) return null;
    return (
      <Card divided={false} style={[styles.card, surface]}>
        {header}
        {footer}
      </Card>
    );
  }

  const selectedIndex = selectedKey === null ? -1 : items.findIndex((it) => it.key === selectedKey);
  const activeIndex = selectedIndex >= 0 ? selectedIndex : 0;
  const active = items[activeIndex];
  const total = items.reduce((a, it) => a + Math.max(0, it.value), 0);
  const widths = ribbonWidths(
    items.map((it) => it.value),
    width,
    selectedIndex,
  );

  const toggle = (key: string) => {
    haptics.tap();
    if (key === selectedKey) {
      setSelectedKey(null);
      return;
    }
    setSelectedKey(key);
    onSelect?.(key);
  };

  const onRibbonPress = (e: GestureResponderEvent) => {
    const index = segmentAt(e.nativeEvent.locationX, widths);
    if (index >= 0) toggle(items[index].key);
  };

  return (
    <Card divided={false} style={[styles.card, surface]}>
      {header}
      <Pressable
        onPress={onRibbonPress}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={styles.ribbon}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <RNAnimated.View pointerEvents="none" style={[styles.clip, clip]}>
          {measured ? (
            <View style={[styles.ribbonRow, { width }]}>
              {items.map((it, i) => (
                <Segment
                  key={it.key}
                  width={widths[i] ?? 0}
                  color={it.color ?? tone(i)}
                  textColor={colors.onCategory}
                  markerColor={colors.textPrimary}
                  selected={i === selectedIndex}
                  dimmed={selectedIndex >= 0 && i !== selectedIndex}
                  first={i === 0}
                  last={i === items.length - 1}
                  percentText={it.percentText}
                  animate={animate}
                />
              ))}
            </View>
          ) : null}
        </RNAnimated.View>
      </Pressable>
      <Readout
        item={active}
        rankText={`${activeIndex + 1}/${items.length}`}
        share={total > 0 ? Math.max(0, active.value) / total : 1 / items.length}
        color={active.color ?? tone(activeIndex)}
        totalText={totalText}
        animate={animate}
        reveal={reveal}
      />
      <View style={styles.chipsContent}>
        {items.map((it, i) => {
          const selected = i === selectedIndex;
          return (
            <Pressable
              key={it.key}
              onPress={() => toggle(it.key)}
              style={({ pressed }) => [styles.chipHit, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={
                it.accessibilityLabel ?? `${it.label}, ${it.amountText}, ${it.percentText}`
              }
            >
              <View
                style={[
                  styles.chip,
                  {
                    borderColor: selected ? colors.textPrimary : colors.border,
                    backgroundColor: selected ? colors.textPrimary : colors.bgSurface,
                  },
                ]}
              >
                <View style={[styles.chipDot, { backgroundColor: it.color ?? tone(i) }]} />
                <AppText
                  variant="caption"
                  color={selected ? colors.bgSurface : undefined}
                  style={styles.chipLabel}
                >
                  {it.label}
                </AppText>
                <AppText
                  variant="meta"
                  tone={selected ? undefined : 'secondary'}
                  color={selected ? colors.bgSurface : undefined}
                >
                  {it.percentText}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
      {footer}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.screen },
  ribbon: { height: RIBBON_HEIGHT, minHeight: minTouchTarget },
  clip: { height: RIBBON_HEIGHT, overflow: 'hidden' },
  ribbonRow: { flexDirection: 'row', height: RIBBON_HEIGHT, paddingTop: LIFT, gap: SEGMENT_GAP },
  segmentBox: { alignItems: 'center', overflow: 'hidden' },
  segment: {
    alignSelf: 'stretch',
    height: SEGMENT_HEIGHT,
    borderRadius: SEGMENT_INNER_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  segmentFirst: { borderTopLeftRadius: radius.lg, borderBottomLeftRadius: radius.lg },
  segmentLast: { borderTopRightRadius: radius.lg, borderBottomRightRadius: radius.lg },
  marker: {
    marginTop: MARKER_GAP,
    width: MARKER_WIDTH,
    maxWidth: '100%',
    height: MARKER_HEIGHT,
    borderRadius: radius.pill,
  },
  readout: { marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  readoutHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill, marginTop: spacing.xs + 1 },
  readoutLabel: { flex: 1 },
  amount: { marginTop: spacing.xs },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    marginTop: spacing.sm,
  },
  track: { flex: 1, height: TRACK_HEIGHT, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: TRACK_HEIGHT, borderRadius: radius.pill },
  totalText: { marginTop: spacing.xs },
  chipsContent: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  footerText: { flexShrink: 1 },
  footerEnd: { textAlign: 'right' },
  chipHit: { minHeight: minTouchTarget, minWidth: minTouchTarget, justifyContent: 'center' },
  chip: {
    minHeight: controlHeight.chip,
    maxWidth: CHIP_MAX_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm - 2,
    paddingHorizontal: spacing.stackGap,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.md,
    borderWidth: borderWidth.hairline,
  },
  chipDot: { width: CHIP_DOT, height: CHIP_DOT, borderRadius: radius.pill },
  chipLabel: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
});

export { styles as labRibbonStyles };
