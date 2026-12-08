import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useLanguage, useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { borderWidth, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon } from '../icons';
import { labelForIso } from './format';
import { DashedLine, Money } from './ledger';

const CHART_HEIGHT = 112;
const EASE = Easing.bezier(...motion.easing);

interface Props {
  monthOffset: number;
  totalsByDate: Map<string, number>;
  countsByDate?: Map<string, number>;
  onOpenDay: (date: string) => void;
}

interface Day {
  day: number;
  date: string;
  total: number;
}

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

function buildDays(monthOffset: number, totals: Map<string, number>): Day[] {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - monthOffset, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const prefix = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`;
  return Array.from({ length: count }, (_, i) => {
    const date = `${prefix}-${pad(i + 1)}`;
    return { day: i + 1, date, total: totals.get(date) ?? 0 };
  });
}

function Bar({ fraction, color, delay, selected, onPress, label }: {
  fraction: number;
  color: string;
  delay: number;
  selected: boolean;
  onPress: () => void;
  label: string;
}) {
  const reduceMotion = useReducedMotion();
  const h = useSharedValue(reduceMotion ? fraction : 0);
  useEffect(() => {
    if (reduceMotion) {
      h.value = fraction;
      return;
    }
    h.value = withDelay(delay, withTiming(fraction, { duration: 600, easing: EASE }));
  }, [fraction, delay, h, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    height: h.value > 0 ? Math.max(h.value * CHART_HEIGHT, 3) : 1,
  }));
  return (
    <Pressable
      onPress={onPress}
      style={styles.barSlot}
      hitSlop={{ top: 8, bottom: 8 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      <Animated.View style={[styles.bar, { backgroundColor: color }, style]} />
    </Pressable>
  );
}

function Chart({ monthOffset, totalsByDate, countsByDate, onOpenDay }: Props) {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const days = useMemo(() => buildDays(monthOffset, totalsByDate), [monthOffset, totalsByDate]);
  const [selected, setSelected] = useState<string | null>(null);

  const { max, peakDate, average, activeDays } = useMemo(() => {
    let m = 0;
    let peak: string | null = null;
    let sum = 0;
    let active = 0;
    for (const d of days) {
      if (d.total > m) {
        m = d.total;
        peak = d.date;
      }
      if (d.total > 0) {
        sum += d.total;
        active += 1;
      }
    }
    return { max: m, peakDate: peak, average: active ? Math.round(sum / active) : 0, activeDays: active };
  }, [days]);

  const active = selected ? days.find((d) => d.date === selected) : null;
  const focus = active ?? (peakDate ? days.find((d) => d.date === peakDate) ?? null : null);
  const focusCount = focus ? countsByDate?.get(focus.date) : undefined;
  const avgBottom = max > 0 ? Math.min(CHART_HEIGHT, (average / max) * CHART_HEIGHT) : 0;

  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={s.title} accessibilityRole="header">{t('reports.chart.title')}</Text>
        <Text style={s.meta}>{t('reports.chart.activeDays', { count: activeDays })}</Text>
      </View>

      {max === 0 || !focus ? (
        <Text style={s.empty}>{t('reports.chart.noSpendingMonth')}</Text>
      ) : (
        <>
          <View style={s.top}>
            <View style={s.topLeft}>
              <Text style={s.label} numberOfLines={1}>
                {t(active ? 'reports.chart.selectedOn' : 'reports.chart.highestOn', { label: labelForIso(focus.date, language) })}
              </Text>
              <Money value={focus.total} size={20} style={s.topValue} />
            </View>
            {focusCount !== undefined && (
              <Text style={s.meta}>{t('reports.entries', { count: focusCount })}</Text>
            )}
          </View>

          <View style={s.chart}>
            <View style={[s.avgLine, { bottom: avgBottom }]} pointerEvents="none">
              <DashedLine color={colors.foil} opacity={0.8} />
            </View>
            <View style={s.bars}>
              {days.map((d, i) => {
                const isSel = d.date === selected;
                return (
                  <Bar
                    key={d.date}
                    fraction={d.total / max}
                    color={isSel ? colors.brand : d.total === 0 ? colors.rule : colors.textTertiary}
                    delay={Math.min(i * 14, 420) + 100}
                    selected={isSel}
                    label={t('reports.chart.dayA11y', { day: d.day, amount: formatAmount(d.total) })}
                    onPress={() => {
                      haptics.select();
                      setSelected((cur) => (cur === d.date ? null : d.date));
                    }}
                  />
                );
              })}
            </View>
          </View>
          <View style={s.axis}>
            <Text style={s.axisText}>1</Text>
            <Text style={[s.axisText, active && s.axisSel]}>{active ? active.day : Math.ceil(days.length / 2)}</Text>
            <Text style={s.axisText}>{days.length}</Text>
          </View>

          {active ? (
            <Animated.View key={active.date} entering={FadeIn.duration(160)}>
              <Pressable
                style={({ pressed }) => [s.callout, pressed && s.pressed]}
                onPress={() => {
                  haptics.tap();
                  onOpenDay(active.date);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('reports.chart.dayOpenA11y', { day: active.day, amount: formatAmount(active.total) })}
              >
                <Text style={s.calloutDay}>{t('reports.chart.day', { day: active.day })}</Text>
                <View style={s.flex} />
                {active.total > 0 ? (
                  <>
                    <Text style={s.calloutLink}>{t('reports.chart.openDay')}</Text>
                    <Icon name="chevronright" size={16} color={colors.brand} strokeWidth={1.6} />
                  </>
                ) : (
                  <Text style={s.calloutDay}>{t('reports.chart.noSpending')}</Text>
                )}
              </Pressable>
            </Animated.View>
          ) : (
            <Text style={s.hint}>{t('reports.chart.hint', { amount: formatAmount(average) })}</Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  barSlot: { flex: 1, height: CHART_HEIGHT, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 1 },
  bar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
      marginTop: spacing.md,
    },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { ...textStyles.title, color: colors.textPrimary },
    meta: { ...textStyles.meta, color: colors.textTertiary },
    top: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      gap: spacing.sm,
      marginTop: spacing.md,
      paddingBottom: spacing.sm,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    topLeft: { flex: 1, minWidth: 0 },
    label: { ...textStyles.label, color: colors.textTertiary },
    topValue: { ...textStyles.numericLarge, fontSize: 21, lineHeight: 24, color: colors.textPrimary, marginTop: spacing.sm },
    chart: {
      height: CHART_HEIGHT,
      marginTop: spacing.md,
      justifyContent: 'flex-end',
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.textTertiary,
    },
    bars: { flexDirection: 'row', alignItems: 'flex-end', height: CHART_HEIGHT },
    avgLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 2,
      zIndex: 1,
    },
    axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
    axisText: { ...textStyles.meta, fontSize: 13, color: colors.textTertiary },
    axisSel: { color: colors.brand, fontFamily: textStyles.numericLarge.fontFamily },
    hint: { ...textStyles.caption, color: colors.textTertiary, minHeight: 44, paddingTop: spacing.sm, textAlignVertical: 'center' },
    callout: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 44,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.raised,
      borderWidth: borderWidth.hairline,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      borderRadius: radius.sm,
    },
    calloutDay: { ...textStyles.meta, color: colors.textSecondary },
    calloutLink: { ...textStyles.button, fontSize: 14, color: colors.brand },
    flex: { flex: 1 },
    pressed: { opacity: 0.7 },
    empty: { ...textStyles.caption, color: colors.textTertiary, textAlign: 'center', paddingVertical: spacing.md },
  });

export function DailySpendChart(props: Props) {
  return <Chart key={props.monthOffset} {...props} />;
}
