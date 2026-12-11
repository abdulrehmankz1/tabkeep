import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../../lib/haptics';
import { borderWidth, radius, spacing, useTheme } from '../../../theme';
import { minTouchTarget } from '../../../theme/spacing';
import { EnterView } from '../../motion/EnterView';
import { RevealView } from '../../motion/RevealView';
import { motionEasing } from '../../motion/tokens';
import { AppText } from '../../ui/AppText';
import { Card } from '../../ui/Card';
import type { CategorySplitItem } from '../CategorySplit';
import { useCardSurface, useChartTone } from '../surface';

export interface LabMosaicProps {
  items: readonly CategorySplitItem[];
  totalText: string;
  onSelect?: (key: string) => void;
}

const GAP = 6;
const PAD = spacing.stackGap;
const MAX_PER_ROW = 4;
const CHAR = 7;
const NUM_CHAR = 9;
const LINE = 16;
const CONNECT = 8;
const LEVEL_GAP = 2;
const LABEL_GAP = 6;
const REVEAL = 240;
const SHIFT = 220;
const COUNT = 360;
const DIM = 0.4;
const DOT = 10;
const METER = 6;
const MIN_HEIGHT = 260;

interface Slot {
  index: number;
  x: number;
  width: number;
  labelInside: boolean;
  showPercent: boolean;
}

interface Callout {
  index: number;
  left: number;
  width: number;
  center: number;
  level: number;
  align: 'left' | 'right' | 'center';
}

interface RowLayout {
  slots: Slot[];
  callouts: Callout[];
  levels: number;
}

function sum(values: readonly number[]) {
  return values.reduce((a, v) => a + v, 0);
}

function textWidth(text: string, char: number, scale: number) {
  return Math.ceil(text.length * char * scale);
}

function splitRows(weights: readonly number[], maxPerRow: number): number[][] {
  const n = weights.length;
  const all = weights.map((_, i) => i);
  if (n <= 3) return [all];
  const lo = Math.max(1, n - maxPerRow);
  const hi = Math.min(n - 1, maxPerRow);
  if (lo > hi) {
    const half = Math.ceil(n / 2);
    return [all.slice(0, half), all.slice(half)];
  }
  const total = sum(weights);
  let best = lo;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let k = lo; k <= hi; k++) {
    const diff = Math.abs(2 * sum(weights.slice(0, k)) - total);
    if (diff < bestDiff) {
      best = k;
      bestDiff = diff;
    }
  }
  return [all.slice(0, best), all.slice(best)];
}

function rowScale(values: readonly number[], avail: number, min: number) {
  let pinned = 0;
  let live = sum(values);
  for (let i = values.length - 1; i >= 0; i--) {
    const scale = live > 0 ? (avail - pinned * min) / live : 0;
    if (values[i] * scale >= min) return scale;
    pinned++;
    live -= values[i];
  }
  return 0;
}

function buildLayout(
  items: readonly CategorySplitItem[],
  width: number,
  fontScale: number,
  selectedIndex: number,
): RowLayout[] {
  if (items.length === 0 || width <= 0) return [];
  const values = items.map((it) => Math.max(0, it.value));
  const weights = sum(values) > 0 ? values : values.map(() => 1);
  const maxPerRow = Math.max(1, Math.min(MAX_PER_ROW, Math.floor((width + GAP) / (minTouchTarget + GAP))));
  const rows = splitRows(weights, maxPerRow);
  const metrics = rows.map((row) => {
    const avail = width - GAP * (row.length - 1);
    const min = Math.min(minTouchTarget, avail / row.length);
    return { avail, min, scale: rowScale(row.map((i) => weights[i]), avail, min) };
  });
  const scales = metrics.map((m) => m.scale).filter((s) => s > 0);
  const scale = scales.length > 0 ? Math.min(...scales) : 0;
  const labelMax = width * 0.55;

  return rows.map((row, r) => {
    const { avail, min } = metrics[r];
    let widths = row.map((i) => Math.min(avail, Math.max(min, weights[i] * scale)));
    const pos = row.indexOf(selectedIndex);
    if (pos >= 0) {
      const amountWidth = textWidth(items[selectedIndex].amountText, NUM_CHAR, fontScale) + PAD * 2;
      const ceiling = avail - min * (row.length - 1);
      const want = Math.min(ceiling, Math.max(widths[pos], amountWidth, minTouchTarget * 2));
      const extra = want - widths[pos];
      if (extra > 0) {
        const free = Math.max(0, avail - sum(widths));
        const slack = widths.map((w, j) => (j === pos ? 0 : Math.max(0, w - min)));
        const slackTotal = sum(slack);
        const take = Math.min(Math.max(0, extra - free), slackTotal);
        widths = widths.map((w, j) => {
          if (j === pos) return w + Math.min(extra, free) + take;
          return slackTotal > 0 ? w - (take * slack[j]) / slackTotal : w;
        });
      }
    }

    let x = 0;
    const slots: Slot[] = row.map((index, j) => {
      const w = widths[j];
      const it = items[index];
      const labelInside = textWidth(it.label, CHAR, fontScale) <= w - PAD * 2;
      const showPercent = textWidth(it.percentText, CHAR, fontScale) <= w - spacing.sm;
      const slot = { index, x, width: w, labelInside, showPercent };
      x += w + GAP;
      return slot;
    });

    const ends = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    let levels = 0;
    const callouts: Callout[] = [];
    slots.forEach((slot) => {
      if (slot.labelInside) return;
      const est = Math.min(labelMax, textWidth(items[slot.index].label, CHAR, fontScale) + spacing.xs);
      let left = slot.x;
      let align: Callout['align'] = 'left';
      if (est <= slot.width) {
        left = slot.x + (slot.width - est) / 2;
        align = 'center';
      } else if (left + est > width) {
        left = Math.max(0, slot.x + slot.width - est);
        align = 'right';
      }
      let right = Math.min(width, left + est);
      let level = 0;
      if (left < ends[0] + LABEL_GAP) {
        if (left >= ends[1] + LABEL_GAP) {
          level = 1;
        } else {
          level = ends[0] <= ends[1] ? 0 : 1;
          left = ends[level] + LABEL_GAP;
          right = Math.max(right, left + minTouchTarget / 2);
          align = 'left';
        }
      }
      ends[level] = right;
      levels = Math.max(levels, level + 1);
      callouts.push({
        index: slot.index,
        left,
        width: right - left,
        center: slot.x + slot.width / 2,
        level,
        align,
      });
    });

    return { slots, callouts, levels };
  });
}

interface Numeric {
  prefix: string;
  suffix: string;
  value: number;
  decimals: number;
  grouped: boolean;
}

function parseNumeric(text: string): Numeric | null {
  const match = /\d[\d,]*(?:\.\d+)?/.exec(text);
  if (!match) return null;
  const raw = match[0];
  const value = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  const dot = raw.indexOf('.');
  return {
    prefix: text.slice(0, match.index),
    suffix: text.slice(match.index + raw.length),
    value,
    decimals: dot < 0 ? 0 : raw.length - dot - 1,
    grouped: raw.includes(','),
  };
}

function formatNumeric(numeric: Numeric, value: number) {
  const [whole, frac] = value.toFixed(numeric.decimals).split('.');
  const int = numeric.grouped ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : whole;
  return `${numeric.prefix}${frac ? `${int}.${frac}` : int}${numeric.suffix}`;
}

function useEased(target: number, enabled: boolean) {
  const [value, setValue] = useState(enabled ? 0 : target);
  const current = useRef(enabled ? 0 : target);

  useEffect(() => {
    if (!enabled) {
      current.current = target;
      return undefined;
    }
    const from = current.current;
    if (from === target) return undefined;
    const start = Date.now();
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / COUNT);
      const next = t >= 1 ? target : from + (target - from) * (1 - (1 - t) ** 3);
      current.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enabled, target]);

  return enabled ? value : target;
}

function useCountText(text: string, enabled: boolean) {
  const numeric = useMemo(() => parseNumeric(text), [text]);
  const value = useEased(numeric ? numeric.value : 0, enabled && numeric !== null);
  if (!enabled || !numeric || value === numeric.value) return text;
  return formatNumeric(numeric, value);
}

interface PillProps {
  item: CategorySplitItem;
  slot: Slot;
  order: number;
  height: number;
  color: string;
  selected: boolean;
  dim: boolean;
  onPress: () => void;
}

function Pill({ item, slot, order, height, color, selected, dim, onPress }: PillProps) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const target = slot.width;
  const fade = dim ? DIM : 1;
  const width = useSharedValue(target);
  const opacity = useSharedValue(fade);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (reduceMotion) {
      width.value = target;
      opacity.value = fade;
      return;
    }
    width.value = withTiming(target, { duration: SHIFT, easing: motionEasing });
    opacity.value = withTiming(fade, { duration: SHIFT, easing: motionEasing });
  }, [fade, opacity, reduceMotion, target, width]);

  const cell = useAnimatedStyle(() => ({ width: width.value, opacity: opacity.value }));

  return (
    <Animated.View style={[{ height }, cell]}>
      <RevealView index={order} style={styles.fill}>
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.fill, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          accessibilityLabel={item.accessibilityLabel ?? `${item.label}, ${item.amountText}, ${item.percentText}`}
        >
          <View
            style={[
              styles.pill,
              { backgroundColor: color, borderColor: selected ? colors.textPrimary : color },
            ]}
          >
            {slot.labelInside ? (
              <AppText variant="caption" color={colors.onCategory} numberOfLines={1}>
                {item.label}
              </AppText>
            ) : null}
            {selected ? (
              <AppText variant="numeric" color={colors.onCategory} numberOfLines={1}>
                {item.amountText}
              </AppText>
            ) : !slot.labelInside && slot.showPercent ? (
              <AppText variant="meta" color={colors.onCategory} numberOfLines={1}>
                {item.percentText}
              </AppText>
            ) : null}
          </View>
        </Pressable>
      </RevealView>
    </Animated.View>
  );
}

interface CalloutLayerProps {
  callouts: readonly Callout[];
  items: readonly CategorySplitItem[];
  lane: number;
  line: number;
  selectedIndex: number;
}

function CalloutLayer({ callouts, items, lane, line, selectedIndex }: CalloutLayerProps) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const seen = useRef(false);
  const signature = callouts.map((c) => `${c.index}:${Math.round(c.left)}:${c.level}`).join('|');

  useEffect(() => {
    if (!seen.current) {
      seen.current = true;
      return;
    }
    if (reduceMotion) {
      opacity.value = 1;
      return;
    }
    opacity.value = 0;
    opacity.value = withDelay(SHIFT - 80, withTiming(1, { duration: 160, easing: motionEasing }));
  }, [opacity, reduceMotion, signature]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const labelTop = (level: number) => lane - CONNECT - (level + 1) * line - level * LEVEL_GAP;

  return (
    <EnterView
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.layer, { height: lane }]}
      enabled={!reduceMotion}
      delay={REVEAL - 20}
      duration={160}
    >
      <Animated.View style={[StyleSheet.absoluteFill, fade]}>
        {callouts.map((c) => {
          const top = labelTop(c.level) + line;
          return (
            <View
              key={`line-${c.index}`}
              style={[
                styles.connector,
                { left: c.center, top, height: lane - top - LEVEL_GAP, backgroundColor: colors.border },
              ]}
            />
          );
        })}
        {callouts.map((c) => (
          <View
            key={`label-${c.index}`}
            style={[
              styles.callout,
              { left: c.left, width: c.width, top: labelTop(c.level), height: line, backgroundColor: colors.bgSurface },
            ]}
          >
            <AppText
              variant="meta"
              tone={selectedIndex < 0 || selectedIndex === c.index ? 'secondary' : 'tertiary'}
              align={c.align}
              numberOfLines={1}
            >
              {items[c.index].label}
            </AppText>
          </View>
        ))}
      </Animated.View>
    </EnterView>
  );
}

function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(1);
  const seen = useRef(false);

  useEffect(() => {
    if (!seen.current) {
      seen.current = true;
      return;
    }
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withTiming(1, { duration: SHIFT, easing: motionEasing });
  }, [id, progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * spacing.xs }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

interface ReadoutProps {
  item: CategorySplitItem;
  color: string;
  fraction: number;
  totalText: string;
}

function Readout({ item, color, fraction, totalText }: ReadoutProps) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const amount = useCountText(item.amountText, !reduceMotion);
  const share = useEased(fraction, !reduceMotion);
  const fill = { width: `${Math.max(0, Math.min(1, share)) * 100}%` as const };

  return (
    <View style={[styles.readout, { borderTopColor: colors.borderSoft }]} accessibilityLiveRegion="polite">
      <Swap id={item.key}>
        <View style={styles.readoutHead}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <AppText variant="bodyMedium" style={styles.readoutLabel}>
            {item.label}
          </AppText>
          <AppText variant="numericMedium" tone="secondary">
            {item.percentText}
          </AppText>
        </View>
      </Swap>
      <View style={styles.readoutAmount}>
        <AppText variant="numericLarge" numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
          {amount}
        </AppText>
        <AppText variant="meta" tone="tertiary" numberOfLines={1} style={styles.total}>
          {`/ ${totalText}`}
        </AppText>
      </View>
      <View style={[styles.meter, { backgroundColor: colors.bgSurfaceAlt }]}>
        <View style={[styles.meterFill, { backgroundColor: colors.accent }, fill]} />
      </View>
    </View>
  );
}

export function LabMosaic({ items, totalText, onSelect }: LabMosaicProps) {
  const colors = useTheme();
  const surface = useCardSurface();
  const tone = useChartTone();
  const window = useWindowDimensions();
  const fontScale = Math.max(1, window.fontScale);
  const guess = Math.max(0, window.width - spacing.screen * 2 - spacing.md * 2 - borderWidth.hairline * 2);
  const [measured, setMeasured] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const sorted = useMemo(() => [...items].sort((a, b) => b.value - a.value), [items]);
  const selectedIndex = selectedKey === null ? -1 : sorted.findIndex((it) => it.key === selectedKey);
  const width = measured > 0 ? measured : guess;

  const base = useMemo(() => buildLayout(sorted, width, fontScale, -1), [sorted, width, fontScale]);
  const layout = useMemo(
    () => (selectedIndex < 0 ? base : buildLayout(sorted, width, fontScale, selectedIndex)),
    [base, sorted, width, fontScale, selectedIndex],
  );

  if (sorted.length === 0) return null;

  const total = sum(sorted.map((it) => Math.max(0, it.value)));
  const activeIndex = selectedIndex < 0 ? 0 : selectedIndex;
  const active = sorted[activeIndex];
  const line = Math.round(LINE * fontScale);
  const pillHeight = Math.max(minTouchTarget, Math.round((layout.length > 1 ? 40 : 52) * fontScale));

  const press = (key: string) => {
    haptics.tap();
    if (selectedKey === key) {
      setSelectedKey(null);
      return;
    }
    setSelectedKey(key);
    onSelect?.(key);
  };

  return (
    <Card divided={false} style={[styles.card, surface]}>
      <View
        style={styles.mosaic}
        onLayout={(e) => {
          const next = e.nativeEvent.layout.width;
          if (Math.abs(next - width) > 0.5) setMeasured(next);
        }}
      >
        {layout.map((row, r) => {
          const levels = Math.max(row.levels, base[r]?.levels ?? 0);
          const lane = levels > 0 ? CONNECT + levels * line + (levels - 1) * LEVEL_GAP : 0;
          return (
            <View key={row.slots[0].index} style={{ height: lane + pillHeight }}>
              <View
                style={[
                  styles.rail,
                  { top: lane + pillHeight / 2 - borderWidth.underline / 2, backgroundColor: colors.borderSoft },
                ]}
              />
              <View style={[styles.cells, { top: lane, height: pillHeight }]}>
                {row.slots.map((slot) => (
                  <Pill
                    key={sorted[slot.index].key}
                    item={sorted[slot.index]}
                    slot={slot}
                    order={slot.index}
                    height={pillHeight}
                    color={tone(slot.index)}
                    selected={slot.index === selectedIndex}
                    dim={selectedIndex >= 0 && slot.index !== selectedIndex}
                    onPress={() => press(sorted[slot.index].key)}
                  />
                ))}
              </View>
              {lane > 0 ? (
                <CalloutLayer
                  callouts={row.callouts}
                  items={sorted}
                  lane={lane}
                  line={line}
                  selectedIndex={selectedIndex}
                />
              ) : null}
            </View>
          );
        })}
      </View>
      <Readout
        item={active}
        color={tone(activeIndex)}
        fraction={total > 0 ? Math.max(0, active.value) / total : 1}
        totalText={totalText}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, minHeight: MIN_HEIGHT },
  mosaic: { flexGrow: 1, justifyContent: 'center', gap: spacing.stackGap },
  rail: { position: 'absolute', left: 0, right: 0, height: borderWidth.underline, borderRadius: radius.pill },
  cells: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', gap: GAP },
  fill: { flex: 1 },
  pressed: { opacity: 0.8 },
  pill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: borderWidth.underline,
  },
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
  connector: { position: 'absolute', width: borderWidth.hairline },
  callout: { position: 'absolute', justifyContent: 'center' },
  readout: {
    marginTop: spacing.md,
    paddingTop: spacing.stackGap,
    borderTopWidth: borderWidth.hairline,
    gap: spacing.xs,
  },
  readoutHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill, marginTop: spacing.xs + 1 },
  readoutLabel: { flex: 1 },
  readoutAmount: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  amount: { flexShrink: 1 },
  total: { flexShrink: 0, maxWidth: '50%' },
  meter: { height: METER, borderRadius: radius.pill, overflow: 'hidden', marginTop: spacing.xs },
  meterFill: { height: '100%', borderRadius: radius.pill },
});
