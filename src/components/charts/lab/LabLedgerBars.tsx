import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../../lib/haptics';
import { useCategoryResolver } from '../../../store/useCategoriesStore';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../../../theme';
import { Icon } from '../../icons';
import { REVEAL_DURATION, motionEasing } from '../../motion/tokens';
import { AppText } from '../../ui/AppText';
import { Card } from '../../ui/Card';
import type { CategorySplitItem } from '../CategorySplit';
import { useCardSurface, useChartTone } from '../surface';

export interface LabLedgerBarsProps {
  items: readonly CategorySplitItem[];
  totalText: string;
  onSelect?: (key: string) => void;
}

const MAX_FULL_ROWS = 5;
const HEAD_WHEN_SPLIT = 4;
const TILE = 36;
const TILE_SMALL = 28;
const GLYPH = 18;
const GLYPH_SMALL = 14;
const BAR = 6;
const BAR_MIN = 6;
const TICKS = 24;
const TICK_HEIGHT = 8;
const TICK_GAP = 2;
const MARKER_HEIGHT = 24;
const ROW_PAD = (minTouchTarget - TILE) / 2;
const DIM = 0.5;
const STAGGER = 0.07;
const RESPOND = { duration: 200, easing: motionEasing } as const;
const EXPAND = { duration: 240, easing: motionEasing } as const;
const REVEAL_FALLBACK_MS = 300;

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function useRowMotion(index: number, selected: boolean, dimmed: boolean, reveal: SharedValue<number>) {
  const reduceMotion = useReducedMotion();
  const active = useSharedValue(0);
  const dim = useSharedValue(0);

  useEffect(() => {
    const a = selected ? 1 : 0;
    const d = dimmed ? 1 : 0;
    if (reduceMotion) {
      active.value = a;
      dim.value = d;
      return;
    }
    active.value = withTiming(a, RESPOND);
    dim.value = withTiming(d, RESPOND);
  }, [active, dim, dimmed, reduceMotion, selected]);

  const rowStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, reveal.value * 1.5 - index * STAGGER));
    return { opacity: p * (1 - DIM * dim.value), transform: [{ translateY: (1 - p) * 6 }] };
  });
  const fillStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, reveal.value * 1.5 - index * STAGGER));
    return { transform: [{ scaleX: p }, { scaleY: 1 + 0.5 * active.value }] };
  });
  const tileStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.06 * active.value }] }));
  const washStyle = useAnimatedStyle(() => ({ opacity: active.value }));

  return { rowStyle, fillStyle, tileStyle, washStyle };
}

function Glyph({ item, small }: { item: CategorySplitItem; small?: boolean }) {
  const colors = useTheme();
  const resolve = useCategoryResolver();
  const byKey = resolve(item.key);
  const resolved = byKey.kind === 'unknown' ? resolve(item.label) : byKey;

  if (resolved.kind === 'unknown') {
    return (
      <AppText variant={small ? 'meta' : 'label'} color={colors.onCategory}>
        {Array.from(item.label.trim())[0]?.toLocaleUpperCase() ?? '#'}
      </AppText>
    );
  }
  return <Icon name={resolved.icon} size={small ? GLYPH_SMALL : GLYPH} color={colors.onCategory} />;
}

interface DetailProps {
  open: boolean;
  item: CategorySplitItem;
  index: number;
  count: number;
  share: number;
  totalText: string;
  color: string;
  inset?: boolean;
}

function Detail({ open, item, index, count, share, totalText, color, inset }: DetailProps) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    const target = open ? 1 : 0;
    progress.value = reduceMotion ? target : withTiming(target, EXPAND);
  }, [open, progress, reduceMotion]);

  const clip = useAnimatedStyle(() => ({ height: progress.value * height, opacity: progress.value }));
  const filled = Math.max(1, Math.round(share * TICKS));

  return (
    <Animated.View
      style={[styles.detailClip, clip]}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      <View
        style={[styles.detailMeasure, inset ? styles.detailInset : null]}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        <View style={[styles.detail, { backgroundColor: colors.bgSurfaceAlt }]}>
          <View style={styles.ticks}>
            {Array.from({ length: TICKS }, (_, t) => (
              <View key={t} style={[styles.tick, { backgroundColor: t < filled ? color : colors.border }]} />
            ))}
          </View>
          <View style={styles.detailLine}>
            <AppText variant="numericSmall" tone="tertiary">
              {`${pad(index + 1)} / ${pad(count)}`}
            </AppText>
            <AppText variant="numericSmall" tone="secondary" align="right" style={styles.detailValue}>
              {`${item.amountText} / ${totalText}`}
            </AppText>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

interface RowProps {
  item: CategorySplitItem;
  index: number;
  count: number;
  share: number;
  totalText: string;
  color: string;
  selected: boolean;
  dimmed: boolean;
  reveal: SharedValue<number>;
  onToggle: () => void;
}

function LedgerRow({ item, index, count, share, totalText, color, selected, dimmed, reveal, onToggle }: RowProps) {
  const colors = useTheme();
  const { rowStyle, fillStyle, tileStyle } = useRowMotion(index, selected, dimmed, reveal);

  return (
    <Animated.View style={rowStyle}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ selected, expanded: selected }}
        accessibilityLabel={item.accessibilityLabel ?? `${item.label}, ${item.amountText}, ${item.percentText}`}
      >
        {index === 0 ? <View style={[styles.marker, { backgroundColor: colors.accent }]} /> : null}
        <Animated.View style={[styles.tile, { backgroundColor: color }, tileStyle]}>
          <Glyph item={item} />
        </Animated.View>
        <View style={styles.body}>
          <View style={styles.titleLine}>
            <AppText variant="bodyMedium" style={styles.label}>
              {item.label}
            </AppText>
            <AppText variant="numeric" align="right" style={styles.amount}>
              {item.amountText}
            </AppText>
          </View>
          <View style={styles.barLine}>
            <Animated.View
              style={[styles.fill, { flexGrow: Math.max(share, 0.0001), backgroundColor: color }, fillStyle]}
            />
            <AppText variant="numericSmall" tone="secondary">
              {item.percentText}
            </AppText>
            <View style={{ flexGrow: Math.max(1 - share, 0), flexBasis: 0 }} />
          </View>
        </View>
      </Pressable>
      <Detail
        open={selected}
        item={item}
        index={index}
        count={count}
        share={share}
        totalText={totalText}
        color={color}
        inset
      />
    </Animated.View>
  );
}

function TailCell({ item, index, color, selected, dimmed, reveal, onToggle }: Omit<RowProps, 'count' | 'share' | 'totalText'>) {
  const colors = useTheme();
  const { rowStyle, tileStyle, washStyle } = useRowMotion(index, selected, dimmed, reveal);

  return (
    <Animated.View style={[styles.cellWrap, rowStyle]}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ selected, expanded: selected }}
        accessibilityLabel={item.accessibilityLabel ?? `${item.label}, ${item.amountText}, ${item.percentText}`}
      >
        <Animated.View style={[styles.wash, { backgroundColor: colors.bgSurfaceAlt }, washStyle]} />
        <Animated.View style={[styles.tile, styles.tileSmall, { backgroundColor: color }, tileStyle]}>
          <Glyph item={item} small />
        </Animated.View>
        <View style={styles.body}>
          <AppText variant="caption" style={styles.label}>
            {item.label}
          </AppText>
          <View style={styles.cellValues}>
            <AppText variant="numericSmall">{item.percentText}</AppText>
            <AppText variant="numericSmall" tone="secondary">
              {item.amountText}
            </AppText>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function LabLedgerBars({ items, totalText, onSelect }: LabLedgerBarsProps) {
  const colors = useTheme();
  const surface = useCardSurface();
  const tone = useChartTone();
  const reduceMotion = useReducedMotion();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [tailKey, setTailKey] = useState<string | null>(null);
  const [laid, setLaid] = useState(false);
  const [started, setStarted] = useState(false);
  const reveal = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion || started) return;
    const begin = () => {
      reveal.value = 0;
      reveal.value = withTiming(1, { duration: REVEAL_DURATION, easing: motionEasing });
      setStarted(true);
    };
    if (!laid) {
      const timer = setTimeout(begin, REVEAL_FALLBACK_MS);
      return () => clearTimeout(timer);
    }
    const frame = requestAnimationFrame(begin);
    return () => cancelAnimationFrame(frame);
  }, [laid, reduceMotion, reveal, started]);

  const count = items.length;
  const total = items.reduce((sum, it) => sum + Math.max(0, it.value), 0);
  const shareOf = (it: CategorySplitItem) => (total > 0 ? Math.min(1, Math.max(0, it.value) / total) : 0);
  const headCount = count > MAX_FULL_ROWS ? HEAD_WHEN_SPLIT : count;
  const activeKey = items.some((it) => it.key === selectedKey) ? selectedKey : null;
  const tailIndex = items.findIndex((it) => it.key === tailKey);
  const tailItem = tailIndex >= headCount ? items[tailIndex] : undefined;

  const toggle = (key: string, isTail: boolean) => {
    haptics.select();
    if (activeKey === key) {
      setSelectedKey(null);
      return;
    }
    setSelectedKey(key);
    if (isTail) setTailKey(key);
    onSelect?.(key);
  };

  return (
    <Card divided={false} style={[styles.card, surface]}>
      <AppText variant="numericLarge" style={styles.total}>
        {totalText}
      </AppText>
      <View style={started || reduceMotion ? null : styles.pending} onLayout={() => setLaid(true)}>
        {items.slice(0, headCount).map((it, i) => (
          <LedgerRow
            key={it.key}
            item={it}
            index={i}
            count={count}
            share={shareOf(it)}
            totalText={totalText}
            color={tone(i)}
            selected={activeKey === it.key}
            dimmed={activeKey !== null && activeKey !== it.key}
            reveal={reveal}
            onToggle={() => toggle(it.key, false)}
          />
        ))}
        {count > headCount ? (
          <View style={[styles.tail, { borderTopColor: colors.borderSoft }]}>
            {items.slice(headCount).map((it, j) => (
              <TailCell
                key={it.key}
                item={it}
                index={headCount + j}
                color={tone(headCount + j)}
                selected={activeKey === it.key}
                dimmed={activeKey !== null && activeKey !== it.key}
                reveal={reveal}
                onToggle={() => toggle(it.key, true)}
              />
            ))}
          </View>
        ) : null}
      </View>
      {tailItem ? (
        <Detail
          open={activeKey === tailItem.key}
          item={tailItem}
          index={tailIndex}
          count={count}
          share={shareOf(tailItem)}
          totalText={totalText}
          color={tone(tailIndex)}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md },
  total: { marginBottom: spacing.sm },
  pending: { opacity: 0 },
  row: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.stackGap,
    paddingVertical: ROW_PAD,
  },
  pressed: { opacity: 0.6 },
  marker: {
    position: 'absolute',
    left: -spacing.md,
    top: (minTouchTarget - MARKER_HEIGHT) / 2,
    width: borderWidth.margin,
    height: MARKER_HEIGHT,
    borderTopRightRadius: radius.pill,
    borderBottomRightRadius: radius.pill,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileSmall: { width: TILE_SMALL, height: TILE_SMALL, borderRadius: radius.sm },
  body: { flex: 1, minWidth: 0, gap: spacing.xs },
  titleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  label: { flex: 1 },
  amount: { flexShrink: 0 },
  barLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fill: {
    flexBasis: 0,
    minWidth: BAR_MIN,
    height: BAR,
    borderRadius: radius.pill,
    transformOrigin: 'left',
  },
  tail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: borderWidth.hairline,
  },
  cellWrap: { width: '50%' },
  cell: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  wash: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.sm },
  cellValues: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm },
  detailClip: { overflow: 'hidden' },
  detailMeasure: { position: 'absolute', top: 0, left: 0, right: 0 },
  detailInset: { paddingLeft: TILE + spacing.stackGap },
  detail: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.stackGap,
    borderRadius: radius.sm,
    gap: spacing.sm,
  },
  ticks: { flexDirection: 'row', gap: TICK_GAP },
  tick: { flex: 1, height: TICK_HEIGHT, borderRadius: radius.pill },
  detailLine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.sm },
  detailValue: { flexShrink: 1 },
});
