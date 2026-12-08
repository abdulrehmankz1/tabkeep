import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useLanguage, useT } from '../../src/i18n';
import { EmptyState } from '../../src/components/EmptyState';
import { ErrorState } from '../../src/components/ErrorState';
import { Icon } from '../../src/components/icons';
import { ReportsLoadingSkeleton } from '../../src/components/ReportsLoadingSkeleton';
import { formatPercent, labelForIso, sharePercents } from '../../src/components/reports/format';
import { AnimatedAmount } from '../../src/components/reports/AnimatedAmount';
import { AnimatedBar } from '../../src/components/reports/AnimatedBar';
import { useCategoryColor } from '../../src/components/reports/useCategoryColor';
import { DailySpendChart } from '../../src/components/reports/DailySpendChart';
import { AmountCell, CategoryChip, DashedLine, Guilloche, Leader, Money, MonthStepper, SectionHeading } from '../../src/components/reports/ledger';
import { initialsFromName } from '../../src/lib/avatarColor';
import { groupCategoryTotals } from '../../src/lib/categories';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { daysForAverage, isInMonth, monthName, monthYearLabel } from '../../src/lib/monthFilter';
import { safePush } from '../../src/lib/navGuard';
import { spendTrend } from '../../src/lib/trend';
import { useMockRefresh } from '../../src/lib/useMockRefresh';
import { useCategoryResolver } from '../../src/store/useCategoriesStore';
import { useExpensesStore } from '../../src/store/useExpensesStore';
import { usePeopleStore } from '../../src/store/usePeopleStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { borderWidth, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';

type Status = 'loading' | 'success' | 'error';
type Tab = 'Overview' | 'Categories' | 'Trends';
const TABS: Tab[] = ['Overview', 'Categories', 'Trends'];
const EASE = Easing.bezier(...motion.easing);
const TRACK_PAD = 3;

function rise(index: number, step = 45) {
  return FadeInDown.delay(Math.min(index, 10) * step + 120).duration(420).easing(EASE);
}

function CategoryStrip({ items, label }: { items: { key: string; total: number; color: string }[]; label: string }) {
  const reduceMotion = useReducedMotion();
  const reveal = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) {
      reveal.value = 1;
      return;
    }
    reveal.value = withDelay(150, withTiming(1, { duration: 900, easing: EASE }));
  }, [reduceMotion, reveal]);
  const revealStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: reveal.value }] }));
  if (items.length === 0) return null;
  return (
    <Animated.View
      style={[stripStyles.strip, revealStyle]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {items.map((item, i) => (
        <View
          key={item.key}
          style={[
            stripStyles.seg,
            { flexGrow: item.total, backgroundColor: item.color },
            i === 0 && stripStyles.first,
            i === items.length - 1 && stripStyles.last,
          ]}
        />
      ))}
    </Animated.View>
  );
}

const stripStyles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 2, height: 28, transformOrigin: 'left' },
  seg: { flexShrink: 0, flexBasis: 0, minWidth: 7, borderRadius: radius.xs },
  first: { borderTopLeftRadius: 6, borderBottomLeftRadius: 6 },
  last: { borderTopRightRadius: 6, borderBottomRightRadius: 6 },
});

export default function Reports() {
  const allExpenses = useExpensesStore((s) => s.expenses);
  const allPeople = usePeopleStore((s) => s.people);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const categoryColor = useCategoryColor();
  const resolveCategory = useCategoryResolver();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [status, setStatus] = useState<Status>('loading');
  const [tab, setTab] = useState<Tab>('Overview');
  const [monthOffset, setMonthOffset] = useState(0);
  const { refreshing, onRefresh } = useMockRefresh();
  const [tabsWidth, setTabsWidth] = useState(0);
  const tabWidth = Math.max(0, (tabsWidth - TRACK_PAD * 2 - borderWidth.hairline * 2) / TABS.length);
  const targetX = TABS.indexOf(tab) * tabWidth;
  const indicatorX = useDerivedValue(() =>
    reduceMotion ? targetX : withSpring(targetX, { damping: 20, stiffness: 220 }),
  );
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: indicatorX.value }] }));

  function onTabsLayout(e: LayoutChangeEvent) {
    setTabsWidth(e.nativeEvent.layout.width);
  }

  useEffect(() => {
    const timer = setTimeout(() => setStatus('success'), 500);
    return () => clearTimeout(timer);
  }, []);

  function retry() {
    setStatus('loading');
    setTimeout(() => setStatus('success'), 500);
  }

  const expenses = useMemo(() => allExpenses.filter((e) => !e.deletedAt), [allExpenses]);
  const people = useMemo(() => allPeople.filter((p) => !p.deletedAt), [allPeople]);
  const thisMonthExpenses = useMemo(
    () => expenses.filter((e) => isInMonth(e.date, monthOffset)),
    [expenses, monthOffset],
  );
  const lastMonthExpenses = useMemo(
    () => expenses.filter((e) => isInMonth(e.date, monthOffset + 1)),
    [expenses, monthOffset],
  );

  const categoryBreakdown = useMemo(
    () =>
      groupCategoryTotals(thisMonthExpenses).map(({ name, total }) => {
        const meta = resolveCategory(name);
        return { name, label: meta.label, total, color: meta.color, icon: meta.icon };
      }),
    [thisMonthExpenses, resolveCategory],
  );
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of thisMonthExpenses) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
    return counts;
  }, [thisMonthExpenses]);

  const monthTotal = categoryBreakdown.reduce((sum, c) => sum + c.total, 0);
  const categoryPercents = useMemo(() => sharePercents(categoryBreakdown.map((c) => c.total)), [categoryBreakdown]);
  const lastMonthTotal = useMemo(
    () => lastMonthExpenses.reduce((sum, e) => sum + Math.abs(e.amount), 0),
    [lastMonthExpenses],
  );
  const trend = spendTrend(monthTotal, lastMonthTotal, monthName(monthOffset + 1), language);
  const averageDays = Math.max(1, daysForAverage(monthOffset));
  const dailyAverage = Math.round(monthTotal / averageDays);

  const biggestExpense = useMemo(
    () => thisMonthExpenses.reduce<(typeof thisMonthExpenses)[number] | null>((max, e) => {
      if (!max || Math.abs(e.amount) > Math.abs(max.amount)) return e;
      return max;
    }, null),
    [thisMonthExpenses],
  );

  const dayTotals = useMemo(() => {
    const totals = new Map<string, { label: string; date: string; total: number; count: number }>();
    for (const e of thisMonthExpenses) {
      const entry = totals.get(e.date) ?? { label: labelForIso(e.date, language), date: e.date, total: 0, count: 0 };
      entry.total += Math.abs(e.amount);
      entry.count += 1;
      totals.set(e.date, entry);
    }
    return Array.from(totals.values());
  }, [thisMonthExpenses, language]);
  const totalsByDate = useMemo(() => new Map(dayTotals.map((d) => [d.date, d.total])), [dayTotals]);
  const countsByDate = useMemo(() => new Map(dayTotals.map((d) => [d.date, d.count])), [dayTotals]);
  const peakDate = useMemo(
    () => dayTotals.reduce<string | null>((best, d) => (best === null || d.total > (totalsByDate.get(best) ?? 0) ? d.date : best), null),
    [dayTotals, totalsByDate],
  );
  const activeDayAverage = dayTotals.length ? Math.round(monthTotal / dayTotals.length) : 0;
  const sortedDays = useMemo(() => [...dayTotals].sort((a, b) => b.date.localeCompare(a.date)), [dayTotals]);

  const peopleBalances = useMemo(
    () =>
      people.map((p) => ({
        ...p,
        balance: p.entries.reduce(
          (sum, e) => (e.direction === 'gave' ? sum + e.amount : sum - e.amount),
          0,
        ),
      })),
    [people],
  );
  const given = peopleBalances.reduce(
    (sum, p) => sum + p.entries.filter((e) => e.direction === 'gave').reduce((s, e) => s + e.amount, 0),
    0,
  );
  const received = peopleBalances.reduce(
    (sum, p) => sum + p.entries.filter((e) => e.direction === 'received').reduce((s, e) => s + e.amount, 0),
    0,
  );
  const outstanding = given - received;

  const isEmpty = expenses.length === 0 && given === 0 && received === 0;
  const monthLabel = monthYearLabel(monthOffset);
  const noExpensesText = monthOffset === 0 ? t('reports.noExpensesYet') : t('reports.noExpensesIn', { month: monthLabel });
  const stripItems = categoryBreakdown.map((c) => ({ key: c.name, total: c.total, color: categoryColor(c.name, c.color) }));

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ReportsLoadingSkeleton />
      </SafeAreaView>
    );
  }

  if (status === 'error') {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ErrorState
          body={t('reports.errorBody')}
          onRetry={retry}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textTertiary} />}
      >
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} accessibilityRole="header">{t('reports.title')}</Text>
            <Text style={styles.subtitle}>{monthLabel}</Text>
          </View>
          <MonthStepper
            canNext={monthOffset > 0}
            onPrev={() => {
              haptics.select();
              setMonthOffset((o) => o + 1);
            }}
            onNext={() => {
              haptics.select();
              setMonthOffset((o) => Math.max(0, o - 1));
            }}
            prevLabel={t('reports.prevMonth')}
            nextLabel={t('reports.nextMonth')}
          />
        </View>

        <View style={styles.tabs} onLayout={onTabsLayout} accessibilityRole="tablist">
          {tabWidth > 0 && <Animated.View style={[styles.tabIndicator, { width: tabWidth }, indicatorStyle]} />}
          {TABS.map((key) => (
            <Pressable
              key={key}
              style={styles.tabBtn}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              onPress={() => {
                haptics.select();
                setTab(key);
              }}
            >
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{t(`reports.tab.${key.toLowerCase()}`)}</Text>
            </Pressable>
          ))}
        </View>

        <Animated.View key={`${tab}-${monthOffset}`} entering={FadeIn.duration(motion.fade)}>
        {isEmpty ? (
          <EmptyState
            icon="chart"
            title={t('reports.empty.title')}
            body={t('reports.empty.body')}
            ctaLabel={t('reports.empty.cta')}
            onPress={() => safePush('/add-expense')}
          />
        ) : tab === 'Overview' ? (
          <>
            <Pressable
              style={({ pressed }) => [styles.noteWrap, pressed && styles.notePressed]}
              onPress={() => safePush(`/report-detail?month=${monthOffset}`)}
              accessibilityRole="button"
              accessibilityLabel={t('reports.totalA11y', { month: monthLabel, amount: formatAmount(monthTotal) })}
            >
              <LinearGradient
                colors={[colors.surface, colors.foilSoft]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.note}
              >
                <Guilloche color={colors.foil} />
                <View style={styles.noteInset} pointerEvents="none" />
                <View style={styles.noteTop}>
                  <Text style={styles.label}>{monthOffset === 0 ? t('reports.thisMonth') : monthLabel}</Text>
                  <Text style={styles.serial}>{t('reports.entries', { count: thisMonthExpenses.length })}</Text>
                </View>
                <AnimatedAmount value={monthTotal} size={40} style={styles.heroAmount} />
                {trend && (
                  <View style={[styles.trendPill, { borderColor: trend.good ? colors.moneyIn : colors.moneyOut }]}>
                    <Text style={[styles.trendPillText, { color: trend.good ? colors.moneyIn : colors.moneyOut }]}>
                      {trend.text}
                    </Text>
                  </View>
                )}
                <CategoryStrip key={monthOffset} items={stripItems} label={t('reports.spendByCategory')} />
                <View style={styles.noteFoot}>
                  <View style={styles.noteLink}>
                    <Text style={styles.noteLinkText}>{t('reports.fullReport')}</Text>
                    <Icon name="chevronright" size={14} color={colors.brand} strokeWidth={1.6} />
                  </View>
                </View>
              </LinearGradient>
            </Pressable>

            <View style={styles.tiles}>
              <Animated.View entering={rise(0)} style={styles.tile}>
                <Text style={styles.label}>{t('reports.dailyAverage')}</Text>
                <AnimatedAmount value={dailyAverage} size={22} style={styles.tileValue} />
                <Text style={styles.tileSmall} numberOfLines={1}>{t('reports.overDays', { count: averageDays })}</Text>
              </Animated.View>
              {biggestExpense && (
                <Animated.View entering={rise(1)} style={styles.tile}>
                  <Text style={styles.label}>{t('reports.biggestExpense')}</Text>
                  <Money value={Math.abs(biggestExpense.amount)} size={22} style={styles.tileValue} />
                  <Text style={styles.tileSmall} numberOfLines={1}>{biggestExpense.note}</Text>
                </Animated.View>
              )}
            </View>

            <DailySpendChart
              monthOffset={monthOffset}
              totalsByDate={totalsByDate}
              countsByDate={countsByDate}
              onOpenDay={(date) => safePush(`/expense-list?date=${date}`)}
            />

            <SectionHeading title={t('reports.udhaar')} />
            <View style={styles.card}>
              <View style={styles.kv}>
                <Text style={styles.kvLabel}>{t('reports.given')}</Text>
                <AmountCell>
                  <Money value={given} size={15} style={[styles.amt, { color: colors.moneyOut }]} />
                </AmountCell>
              </View>
              <View style={styles.kv}>
                <Text style={styles.kvLabel}>{t('reports.receivedBack')}</Text>
                <AmountCell>
                  <Money value={received} size={15} style={[styles.amt, { color: colors.moneyIn }]} />
                </AmountCell>
              </View>
              <View style={[styles.kv, peopleBalances.length === 0 && styles.lastRow]}>
                <Text style={styles.kvLabelStrong}>{t('reports.outstanding')}</Text>
                <AmountCell>
                  <Money value={outstanding} size={15} style={[styles.amt, styles.amtStrong]} />
                </AmountCell>
              </View>

              {peopleBalances.map((p, index) => (
                <Animated.View key={p.id} entering={rise(index)}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.personRow,
                      index === peopleBalances.length - 1 && styles.lastRow,
                      pressed && styles.rowPressed,
                    ]}
                    onPress={() => safePush(`/person/${p.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${formatAmount(Math.abs(p.balance))}`}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{initialsFromName(p.name)}</Text>
                    </View>
                    <Text style={styles.personName} numberOfLines={1}>{p.name}</Text>
                    <AmountCell>
                      <Money
                        value={Math.abs(p.balance)}
                        size={15}
                        style={[styles.amt, { color: p.balance >= 0 ? colors.moneyIn : colors.moneyOut }]}
                      />
                    </AmountCell>
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          </>
        ) : tab === 'Categories' ? (
          <View style={[styles.card, styles.cardTop]}>
            {categoryBreakdown.length === 0 ? (
              <Text style={styles.emptyText}>{noExpensesText}</Text>
            ) : (
              categoryBreakdown.map((c, index) => {
                const share = monthTotal > 0 ? c.total / monthTotal : 0;
                const pct = categoryPercents[index];
                const color = categoryColor(c.name, c.color);
                const pctText = formatPercent(c.total, monthTotal, pct);
                return (
                  <Animated.View key={c.name} entering={rise(index, 50)}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.band,
                        index === categoryBreakdown.length - 1 && styles.lastRow,
                        pressed && styles.rowPressed,
                      ]}
                      onPress={() => {
                        haptics.tap();
                        safePush(`/expense-list?month=${monthOffset}&category=${encodeURIComponent(c.name)}`);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t('reports.categoryA11y', { name: c.label, amount: formatAmount(c.total), percent: pctText.replace('%', '') })}
                    >
                      <View style={styles.bandHead}>
                        <CategoryChip icon={c.icon} color={color} />
                        <View style={styles.grow}>
                          <Text style={styles.bandName} numberOfLines={1}>{c.label}</Text>
                          <Text style={styles.bandMeta} numberOfLines={1}>
                            {t('reports.entries', { count: categoryCounts.get(c.name) ?? 0 })} · {pctText}
                          </Text>
                        </View>
                        <Icon name="chevronright" size={16} color={colors.textTertiary} strokeWidth={1.6} />
                        <AmountCell width={100}>
                          <Money value={c.total} size={15} style={styles.amt} />
                        </AmountCell>
                      </View>
                      <AnimatedBar fraction={share} color={color} delay={index * 70 + 100} />
                    </Pressable>
                  </Animated.View>
                );
              })
            )}
          </View>
        ) : dayTotals.length === 0 ? (
          <View style={[styles.card, styles.cardTop]}>
            <Text style={styles.emptyText}>{noExpensesText}</Text>
          </View>
        ) : (
          <>
            <View style={styles.stub} accessible accessibilityLabel={t('reports.avgActiveDay', { amount: formatAmount(activeDayAverage) })}>
              <View style={styles.stubTop} pointerEvents="none"><DashedLine color={colors.textTertiary} /></View>
              <View style={styles.stubBottom} pointerEvents="none"><DashedLine color={colors.textTertiary} /></View>
              <Text style={styles.label}>{t('reports.avgActiveDayLabel')}</Text>
              <Money value={activeDayAverage} size={22} style={styles.stubValue} />
            </View>
            <SectionHeading title={t('reports.dayBook')} />
            <View style={styles.card}>
              {sortedDays.map((d, index) => {
                const isPeak = d.date === peakDate;
                return (
                  <Animated.View key={d.date} entering={rise(index, 40)}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.dayRow,
                        index === sortedDays.length - 1 && styles.lastRow,
                        pressed && styles.rowPressed,
                      ]}
                      onPress={() => {
                        haptics.tap();
                        safePush(`/expense-list?date=${d.date}`);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t(isPeak ? 'reports.dayA11yHighest' : 'reports.dayA11y', { label: d.label, amount: formatAmount(d.total) })}
                    >
                      <Text style={styles.dayLabel} numberOfLines={1}>{d.label}</Text>
                      {isPeak && (
                        <View style={styles.peakBadge}>
                          <Text style={styles.peakText}>{t('reports.highest')}</Text>
                        </View>
                      )}
                      <Leader />
                      <Text style={styles.dayCount}>{t('reports.dayCount', { count: d.count })}</Text>
                      <AmountCell>
                        <Money value={d.total} size={15} style={[styles.amt, isPeak && styles.amtStrong]} />
                      </AmountCell>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
          </>
        )}
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + 4,
      paddingBottom: spacing.xl,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      minHeight: 44,
      marginBottom: spacing.sm + 4,
    },
    headText: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
    },
    subtitle: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: spacing.xs,
    },
    tabs: {
      flexDirection: 'row',
      padding: TRACK_PAD,
      borderRadius: radius.md,
      backgroundColor: colors.raised,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    tabIndicator: {
      position: 'absolute',
      top: TRACK_PAD,
      bottom: TRACK_PAD,
      left: TRACK_PAD,
      borderRadius: 9,
      backgroundColor: colors.surface,
      boxShadow: `0px 1px 0px ${colors.keyEdge}`,
    },
    tabBtn: {
      flex: 1,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 9,
    },
    tabText: {
      ...textStyles.body,
      fontFamily: textStyles.listItem.fontFamily,
      fontSize: 14.5,
      color: colors.textSecondary,
    },
    tabTextActive: {
      fontFamily: textStyles.bodyStrong.fontFamily,
      color: colors.textPrimary,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    noteWrap: {
      marginTop: spacing.sm + 4,
      borderRadius: radius.lg,
      boxShadow: `0px 10px 28px -14px ${colors.shadow}`,
    },
    notePressed: {
      transform: [{ translateY: 1 }],
    },
    note: {
      position: 'relative',
      overflow: 'hidden',
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      paddingHorizontal: spacing.md + 4,
      paddingTop: spacing.md + 4,
      paddingBottom: spacing.md,
    },
    noteInset: {
      position: 'absolute',
      top: 5,
      left: 5,
      right: 5,
      bottom: 5,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: 11,
    },
    noteTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    serial: {
      ...textStyles.meta,
      fontSize: 13,
      letterSpacing: 0.7,
      color: colors.foil,
    },
    heroAmount: {
      ...textStyles.heroAmount,
      color: colors.textPrimary,
      marginTop: spacing.sm + 4,
      marginBottom: spacing.sm + 4,
    },
    trendPill: {
      alignSelf: 'flex-start',
      borderWidth: borderWidth.hairline,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 3,
      marginBottom: spacing.sm + 4,
      backgroundColor: colors.surface,
    },
    trendPillText: {
      ...textStyles.caption,
      fontFamily: textStyles.listItem.fontFamily,
    },
    noteFoot: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      marginTop: spacing.sm + 2,
    },
    noteLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    noteLinkText: {
      ...textStyles.button,
      fontSize: 14,
      color: colors.brand,
    },
    tiles: {
      flexDirection: 'row',
      gap: spacing.sm + 4,
      marginTop: spacing.sm + 4,
    },
    tile: {
      flex: 1,
      minWidth: 0,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      padding: spacing.md,
    },
    tileValue: {
      ...textStyles.numericLarge,
      fontSize: 22,
      lineHeight: 26,
      color: colors.textPrimary,
      marginTop: spacing.sm + 2,
      marginBottom: 6,
    },
    tileSmall: {
      ...textStyles.caption,
      color: colors.textTertiary,
    },
    card: {
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs,
    },
    cardTop: {
      marginTop: spacing.sm + 4,
    },
    kv: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 44,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    kvLabel: {
      ...textStyles.body,
      flex: 1,
      color: colors.textPrimary,
    },
    kvLabelStrong: {
      ...textStyles.bodyStrong,
      flex: 1,
      color: colors.textPrimary,
    },
    lastRow: {
      borderBottomWidth: 0,
    },
    amt: {
      ...textStyles.numeric,
      color: colors.textPrimary,
    },
    amtStrong: {
      fontFamily: textStyles.numericLarge.fontFamily,
    },
    personRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 60,
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowPressed: {
      backgroundColor: colors.raised,
      borderRadius: radius.md,
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.brandSoft,
    },
    avatarText: {
      ...textStyles.title,
      fontSize: 16,
      color: colors.brand,
    },
    personName: {
      ...textStyles.listItem,
      flex: 1,
      color: colors.textPrimary,
    },
    band: {
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm + 2,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    bandHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 60,
    },
    grow: {
      flex: 1,
      minWidth: 0,
    },
    bandName: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    bandMeta: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: 2,
    },
    stub: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
      paddingVertical: spacing.sm + 4,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.raised,
    },
    stubTop: {
      position: 'absolute',
      top: -1,
      left: 0,
      right: 0,
    },
    stubBottom: {
      position: 'absolute',
      bottom: -1,
      left: 0,
      right: 0,
    },
    stubValue: {
      ...textStyles.numericLarge,
      fontSize: 22,
      lineHeight: 26,
      color: colors.textPrimary,
    },
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    dayLabel: {
      ...textStyles.listItem,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    peakBadge: {
      borderWidth: borderWidth.strong,
      borderColor: colors.foil,
      borderRadius: radius.stamp,
      paddingHorizontal: 6,
      paddingVertical: 1,
      transform: [{ rotate: '-4deg' }],
    },
    peakText: {
      ...textStyles.stamp,
      fontSize: 13,
      lineHeight: 14,
      color: colors.foil,
    },
    dayCount: {
      ...textStyles.numericSmall,
      color: colors.textTertiary,
    },
    emptyText: {
      ...textStyles.caption,
      color: colors.textTertiary,
      textAlign: 'center',
      paddingVertical: spacing.md,
    },
  });
