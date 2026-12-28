import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useLanguage, useT } from '../../i18n';
import { shortMonth } from '../../lib/dateGroup';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { borderWidth, motion, radius, spacing, useTheme } from '../../theme';
import { EntranceView } from '../motion/EntranceView';
import { ActionButton, AppText } from '../ui';
import { labelForIso } from './format';
import { axisTicks, barHeight, buildChartDays, dayMarks, dayTone, EMPTY_BAR, peakDay, type AxisTick, type DayTone, type StripDay } from './strip';

export const DAILY_CHART_HEIGHT = 120;
const EASE = Easing.bezier(...motion.easing);
const BAR_MAX = 8;
const GROW_DURATION = 240;
const PULSE_SCALE = 1.4;
const TICK_WIDTH = 64;

function Bar({
  height,
  slotHeight,
  delay,
  selected,
  today,
  tone,
  label,
  onPress,
}: {
  height: number;
  slotHeight: number;
  delay: number;
  selected: boolean;
  today: boolean;
  tone: DayTone;
  label: string;
  onPress: () => void;
}) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const empty = height <= EMPTY_BAR;
  const target = empty ? 0 : height;
  const [h] = useState(() => new Animated.Value(reduceMotion ? target : 0));
  const [scale] = useState(() => new Animated.Value(1));
  const pulsedRef = useRef(false);
  useEffect(() => {
    if (reduceMotion) {
      h.setValue(target);
      return;
    }
    const anim = Animated.timing(h, { toValue: target, duration: GROW_DURATION, delay, easing: EASE, useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [target, delay, h, reduceMotion]);
  useEffect(() => {
    if (!today || reduceMotion || pulsedRef.current) return;
    pulsedRef.current = true;
    Animated.sequence([
      Animated.delay(delay + GROW_DURATION),
      Animated.timing(scale, { toValue: PULSE_SCALE, duration: 150, easing: EASE, useNativeDriver: false }),
      Animated.timing(scale, { toValue: 1, duration: 200, easing: EASE, useNativeDriver: false }),
    ]).start();
  }, [today, delay, scale, reduceMotion]);
  const grow = { height: h, transform: [{ scaleX: scale }] };
  const pulse = { transform: [{ scale }] };
  const fill =
    tone === 'high'
      ? colors.chartHigh
      : tone === 'low'
        ? colors.chartLow
        : today
          ? colors.chartToday
          : selected
            ? colors.textSecondary
            : colors.textTertiary;
  const muted = tone === 'neutral' && !today && !selected;
  const outline = selected ? { borderWidth: borderWidth.strong, borderColor: colors.textPrimary } : null;

  return (
    <Pressable
      onPress={onPress}
      style={[styles.slot, { height: slotHeight }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={`daily-bar-${tone}${today ? '-today' : ''}`}
    >
      {empty ? (
        <Animated.View
          testID={today ? 'daily-empty-today' : undefined}
          style={[
            styles.emptyDot,
            { backgroundColor: selected ? colors.textPrimary : colors.border },
            pulse,
          ]}
        />
      ) : (
        <Animated.View style={[styles.bar, { backgroundColor: fill, opacity: muted ? 0.55 : 1 }, outline, grow]} />
      )}
    </Pressable>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <AppText variant="meta" tone="secondary" numberOfLines={1} style={styles.legendText}>
        {label}
      </AppText>
    </View>
  );
}

export interface DailyStripProps {
  monthOffset: number;
  totalsByDate: Map<string, number>;
  todayKey: string;
  onOpenDay: (date: string) => void;
  height?: number;
  title?: string;
}

function Strip({ monthOffset, totalsByDate, todayKey, onOpenDay, height = DAILY_CHART_HEIGHT, title }: DailyStripProps) {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const days = useMemo(() => buildChartDays(monthOffset, todayKey, totalsByDate), [monthOffset, todayKey, totalsByDate]);
  const ticks = useMemo(() => axisTicks(days, todayKey), [days, todayKey]);
  const marks = useMemo(() => dayMarks(days), [days]);
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const peak = useMemo(() => peakDay(days), [days]);
  const max = peak?.total ?? 0;
  const active = selected ? (days.find((d) => d.date === selected) ?? null) : null;
  const focus = active ?? peak;
  const focusLabel = focus ? labelForIso(focus.date, language) : '';
  const hasToday = days.some((d) => d.date === todayKey);
  const last = days.length - 1;

  function barFor(d: StripDay) {
    return d.total > 0 ? barHeight(d.total, max, height) : EMPTY_BAR;
  }

  function tickLabel(tick: AxisTick) {
    if (tick.today) return t('dates.today');
    const day = Number(tick.date.slice(8, 10));
    return tick.withMonth ? `${day} ${shortMonth(Number(tick.date.slice(5, 7)), language)}` : `${day}`;
  }

  function tickStyle(tick: AxisTick) {
    if (tick.today) return [styles.axisText, { left: `${((tick.index + 0.5) / days.length) * 100}%` as const, marginLeft: -TICK_WIDTH / 2 }];
    if (tick.index === 0) return [styles.axisText, styles.axisStart, { left: 0 }];
    if (tick.index === last) return [styles.axisText, styles.axisEnd, { right: 0 }];
    return [styles.axisText, { left: `${((tick.index + 0.5) / days.length) * 100}%` as const, marginLeft: -TICK_WIDTH / 2 }];
  }

  return (
    <View>
      <View style={styles.headRow}>
        <AppText variant="label" tone="secondary" style={styles.title}>
          {title ?? t('reports.chart.title')}
        </AppText>
        <EntranceView
          key={`${active ? 'day' : 'peak'}:${focus?.date ?? ''}`}
          enabled={picked && !reduceMotion}
          duration={150}
          style={styles.readout}
        >
          {focus ? (
            <AppText variant="meta" tone="tertiary">
              {active ? focusLabel : t('reports.chart.highestOn', { label: focusLabel })}
            </AppText>
          ) : null}
          <AppText variant="bodyStrong" tone={focus && focus.total > 0 ? 'primary' : 'tertiary'} numberOfLines={focus && focus.total > 0 ? 1 : undefined}>
            {focus && focus.total > 0 ? formatAmount(focus.total) : t('reports.chart.noSpending')}
          </AppText>
        </EntranceView>
      </View>

      <View style={[styles.bars, { height, borderBottomColor: colors.border }]}>
        {days.map((d, i) => (
          <Bar
            key={d.date}
            height={barFor(d)}
            slotHeight={height}
            delay={Math.min(i * 6, 160)}
            selected={d.date === selected}
            today={d.date === todayKey}
            tone={dayTone(d.date, marks)}
            label={t('reports.chart.dayA11y', { label: labelForIso(d.date, language), amount: formatAmount(d.total) })}
            onPress={() => {
              haptics.select();
              setPicked(true);
              setSelected((cur) => (cur === d.date ? null : d.date));
            }}
          />
        ))}
      </View>
      {hasToday ? (
        <View style={styles.markers} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {days.map((d) => (
            <View key={d.date} style={styles.markerSlot}>
              {d.date === todayKey ? <View testID="daily-today-marker" style={[styles.marker, { backgroundColor: colors.chartToday }]} /> : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.axis} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {ticks.map((tick) => (
          <AppText key={tick.date} testID={tick.today ? 'daily-axis-today' : undefined} variant="meta" tone={tick.today ? 'primary' : 'tertiary'} numberOfLines={1} style={tickStyle(tick)}>
            {tickLabel(tick)}
          </AppText>
        ))}
      </View>

      <View style={styles.legend} testID="daily-strip-legend">
        <LegendItem color={colors.chartHigh} label={t('reports.chart.legendHigh')} />
        <LegendItem color={colors.chartLow} label={t('reports.chart.legendLow')} />
        {hasToday ? <LegendItem color={colors.chartToday} label={t('reports.chart.legendToday')} /> : null}
      </View>

      {active && active.total > 0 ? (
        <ActionButton
          style={styles.open}
          variant="secondary"
          size="sm"
          label={t('reports.chart.openDay', { label: focusLabel })}
          accessibilityLabel={t('reports.chart.openDayA11y', { label: focusLabel, amount: formatAmount(active.total) })}
          onPress={() => onOpenDay(active.date)}
        />
      ) : !active ? (
        <AppText variant="caption" tone="tertiary" style={styles.hint}>
          {t('reports.chart.tapHint')}
        </AppText>
      ) : null}
    </View>
  );
}

export function DailyStrip(props: DailyStripProps) {
  return <Strip key={props.monthOffset} {...props} />;
}

const styles = StyleSheet.create({
  headRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    marginBottom: spacing.md,
  },
  title: { flexShrink: 1 },
  readout: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.sm, flexShrink: 1 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: borderWidth.hairline },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 1 },
  bar: { width: '100%', maxWidth: BAR_MAX, borderTopLeftRadius: radius.pill, borderTopRightRadius: radius.pill, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  emptyDot: { width: 4, height: 4, borderRadius: radius.pill, marginBottom: 2 },
  markers: { flexDirection: 'row', height: 6, marginTop: 3 },
  markerSlot: { flex: 1, alignItems: 'center' },
  marker: { width: 5, height: 5, borderRadius: radius.pill },
  axis: { height: 24, marginTop: spacing.xs },
  axisText: { position: 'absolute', width: TICK_WIDTH, textAlign: 'center' },
  axisStart: { textAlign: 'left', width: TICK_WIDTH * 1.5 },
  axisEnd: { textAlign: 'right', width: TICK_WIDTH * 1.5 },
  legend: { flexDirection: 'row', alignItems: 'center', columnGap: spacing.md, marginTop: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  legendDot: { width: 8, height: 8, borderRadius: radius.pill },
  legendText: { flexShrink: 1 },
  open: { alignSelf: 'flex-start', marginTop: spacing.sm },
  hint: { marginTop: spacing.xs },
});
