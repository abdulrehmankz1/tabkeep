import { useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage, useT } from '../../src/i18n';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { EntranceView } from '../../src/components/motion/EntranceView';
import { RevealView } from '../../src/components/motion/RevealView';
import { useFirstReveal, useMonthSwap } from '../../src/components/motion/useFirstReveal';
import { ReportsSkeleton } from '../../src/components/skeleton/ScreenSkeletons';
import { SkeletonSwap } from '../../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../../src/components/skeleton/useScreenStatus';
import { CategoryBarRow } from '../../src/components/reports/CategoryBarRow';
import { DailyStrip } from '../../src/components/reports/DailyStrip';
import { IncomeVsSpentCard } from '../../src/components/reports/IncomeVsSpentCard';
import { formatPercent, sharePercents } from '../../src/components/reports/format';
import { ReportSparkline } from '../../src/components/reports/ReportCharts';
import { SectionHead } from '../../src/components/reports/SectionHead';
import {
  ActionButton,
  AmountText,
  AppText,
  Card,
  EmptyState,
  ErrorState,
  HeroNumber,
  MonthSwitcher,
  ScreenHeader,
  useTabBarSpace,
} from '../../src/components/ui';
import { groupCategoryTotals } from '../../src/lib/categories';
import { spendTotalsByDate } from '../../src/lib/dailySpend';
import { haptics } from '../../src/lib/haptics';
import { monthKeyForOffset } from '../../src/lib/incomeForm';
import { incomeTotalForMonth } from '../../src/lib/incomeTotals';
import { daysForAverage, isInMonth, monthName, monthYearLabel } from '../../src/lib/monthFilter';
import { safePush } from '../../src/lib/navGuard';
import { spendTrend } from '../../src/lib/trend';
import { useMockRefresh } from '../../src/lib/useMockRefresh';
import { useScrollToTopOnBlur } from '../../src/lib/useScrollToTopOnBlur';
import { useCategoryResolver } from '../../src/store/useCategoriesStore';
import { useExpensesStore } from '../../src/store/useExpensesStore';
import { useIncomeStore } from '../../src/store/useIncomeStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../../src/theme';

const TREND_MONTHS = 6;

export default function Reports() {
  const allExpenses = useExpensesStore((s) => s.expenses);
  const incomes = useIncomeStore((s) => s.incomes);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const todayKey = useTodayKey();
  const bottom = useTabBarSpace();
  const resolveCategory = useCategoryResolver();
  const { status, retry } = useScreenStatus();
  const [monthOffset, setMonthOffset] = useState(0);
  const { refreshing, onRefresh } = useMockRefresh();
  const reveal = useFirstReveal(status === 'success');
  const swap = useMonthSwap(monthOffset);
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTopOnBlur(scrollRef);

  const expenses = useMemo(() => allExpenses.filter((e) => !e.deletedAt), [allExpenses]);
  const monthExpenses = useMemo(() => expenses.filter((e) => isInMonth(e.date, monthOffset)), [expenses, monthOffset]);
  const lastMonthTotal = useMemo(
    () => expenses.filter((e) => isInMonth(e.date, monthOffset + 1)).reduce((sum, e) => sum + Math.abs(e.amount), 0),
    [expenses, monthOffset],
  );

  const monthlyTotals = useMemo(
    () =>
      Array.from({ length: TREND_MONTHS }, (_, i) => monthOffset + TREND_MONTHS - 1 - i).map((o) =>
        expenses.filter((e) => isInMonth(e.date, o)).reduce((sum, e) => sum + Math.abs(e.amount), 0),
      ),
    [expenses, monthOffset],
  );

  const categories = useMemo(
    () =>
      groupCategoryTotals(monthExpenses).map(({ name, total }) => {
        const { label, color } = resolveCategory(name);
        return { name, total, label, color };
      }),
    [monthExpenses, resolveCategory],
  );
  const percents = useMemo(() => sharePercents(categories.map((c) => c.total)), [categories]);
  const monthTotal = categories.reduce((sum, c) => sum + c.total, 0);
  const maxShare = monthTotal > 0 && categories.length > 0 ? categories[0].total / monthTotal : 1;
  const hasTrendLine = monthlyTotals.filter((v) => v > 0).length > 1;
  const trend = spendTrend(monthTotal, lastMonthTotal, monthName(monthOffset + 1, language), language);
  const perDay = Math.round(monthTotal / Math.max(1, daysForAverage(monthOffset)) / 100) * 100;
  const biggest = useMemo(
    () => monthExpenses.reduce((max, e) => Math.max(max, Math.abs(e.amount)), 0),
    [monthExpenses],
  );
  const totalsByDate = useMemo(() => spendTotalsByDate(expenses), [expenses]);
  const monthIncome = useMemo(
    () => incomeTotalForMonth(incomes, monthKeyForOffset(monthOffset)),
    [incomes, monthOffset],
  );

  const isEmpty = expenses.length === 0;
  const monthLabel = monthYearLabel(monthOffset, language);

  const header = (
    <ScreenHeader
      variant="tab"
      title={t('reports.title')}
      right={
        isEmpty ? undefined : (
          <MonthSwitcher
            compact
            style={[styles.switcher, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}
            label={monthLabel}
            onPrev={() => {
              haptics.select();
              setMonthOffset((o) => o + 1);
            }}
            onNext={() => {
              haptics.select();
              setMonthOffset((o) => Math.max(0, o - 1));
            }}
            nextDisabled={monthOffset === 0}
          />
        )
      }
    />
  );

  if (status === 'error') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        {header}
        <ErrorState body={t('reports.errorBody')} onRetry={retry} />
      </SafeAreaView>
    );
  }

  const spentLabel = t('reports.spentIn', { month: monthName(monthOffset, language) });
  const cardBg = { backgroundColor: colors.bgSurface };
  const cashflow = (
    <IncomeVsSpentCard
      income={monthIncome}
      spent={monthTotal}
      onPress={() => safePush(`/income-list?month=${monthOffset}`)}
    />
  );

  const spending =
    monthExpenses.length === 0 ? (
      <>
        <Card divided={false} style={[styles.heroCard, cardBg]}>
          <AppText variant="meta" tone="secondary" numberOfLines={1}>
            {spentLabel}
          </AppText>
          <HeroNumber amount={0} style={styles.hero} />
          <AppText variant="caption" tone="secondary" style={styles.caption}>
            {monthOffset === 0 ? t('reports.noExpensesYet') : t('reports.noExpensesIn', { month: monthLabel })}
          </AppText>
        </Card>
        {monthIncome > 0 ? cashflow : null}
      </>
    ) : (
      <>
        <RevealView index={0} enabled={reveal}>
          <Card divided={false} style={[styles.heroCard, cardBg]}>
            <AppText variant="meta" tone="secondary" numberOfLines={1}>
              {spentLabel}
            </AppText>
            <HeroNumber amount={monthTotal} style={styles.hero} />
            {trend ? (
              <View style={styles.trend}>
                {hasTrendLine ? <ReportSparkline values={monthlyTotals} /> : null}
                <AppText variant="caption" tone="secondary" style={styles.trendText}>
                  {trend.text}
                </AppText>
              </View>
            ) : null}
            <View style={[styles.stats, { borderTopColor: colors.borderSoft }]}>
              <View style={styles.stat}>
                <AmountText amount={perDay} tone="neutral" role="numeric" fit style={styles.statValue} />
                <AppText variant="meta" tone="tertiary" align="center" numberOfLines={2}>
                  {t('reports.perDay')}
                </AppText>
              </View>
              <View style={[styles.stat, styles.statDivided, { borderLeftColor: colors.borderSoft }]}>
                <AmountText amount={biggest} tone="neutral" role="numeric" fit style={styles.statValue} />
                <AppText variant="meta" tone="tertiary" align="center" numberOfLines={2}>
                  {t('reports.biggest')}
                </AppText>
              </View>
              <View style={[styles.stat, styles.statDivided, { borderLeftColor: colors.borderSoft }]}>
                <AppText variant="numeric" align="center" numberOfLines={1}>
                  {monthExpenses.length}
                </AppText>
                <AppText variant="meta" tone="tertiary" align="center" numberOfLines={2}>
                  {t('reports.entriesLabel')}
                </AppText>
              </View>
            </View>
          </Card>
        </RevealView>

        <RevealView index={1} enabled={reveal}>
          {cashflow}
        </RevealView>

        <RevealView index={2} enabled={reveal}>
          <Card divided={false} style={[styles.chartCard, cardBg]}>
            <DailyStrip
              monthOffset={monthOffset}
              totalsByDate={totalsByDate}
              todayKey={todayKey}
              onOpenDay={(date) => safePush(`/expense-list?date=${date}`)}
            />
          </Card>
        </RevealView>

        <RevealView index={3} enabled={reveal}>
          <SectionHead
            title={t('reports.spendByCategory')}
            linkLabel={t('reports.fullReport')}
            onLink={() => safePush(`/report-detail?month=${monthOffset}`)}
          />
          <Card divided={false} style={[styles.listCard, cardBg]}>
            {categories.map((c, i) => (
              <CategoryBarRow
                key={c.name}
                label={c.label}
                color={c.color}
                total={c.total}
                share={monthTotal > 0 ? c.total / monthTotal : 0}
                maxShare={maxShare}
                pctText={formatPercent(c.total, monthTotal, percents[i])}
                index={i}
                reveal={reveal}
                onPress={() =>
                  safePush(`/expense-list?month=${monthOffset}&category=${encodeURIComponent(c.name)}`)
                }
              />
            ))}
          </Card>
          <ActionButton
            variant="secondary"
            icon="download"
            label={t('export.monthPdf')}
            onPress={() => {
              haptics.tap();
              safePush(`/export-report?month=${monthOffset}`);
            }}
            style={styles.download}
          />
        </RevealView>
      </>
    );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      {header}
      <SkeletonSwap loading={status === 'loading'} skeleton={<ReportsSkeleton />}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          ref={scrollRef}
          contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textTertiary} />}
        >
          {isEmpty ? (
            <EmptyState icon="chart" title={t('reports.empty.title')} body={t('reports.empty.body')} />
          ) : (
            <EntranceView key={monthOffset} {...swap} enabled={!reveal && swap.enabled}>
              {spending}
            </EntranceView>
          )}
        </ScrollView>
      </SkeletonSwap>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.stackGap, flexGrow: 1 },
  switcher: { borderRadius: radius.pill, borderWidth: borderWidth.strong, minHeight: minTouchTarget },
  heroCard: { padding: spacing.md },
  hero: { marginTop: spacing.sm },
  trend: { flexDirection: 'row', alignItems: 'center', gap: spacing.stackGap, marginTop: spacing.stackGap },
  trendText: { flex: 1 },
  caption: { marginTop: spacing.stackGap },
  stats: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: borderWidth.hairline,
  },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  statDivided: { borderLeftWidth: borderWidth.hairline },
  statValue: { maxWidth: '100%' },
  chartCard: { padding: spacing.md, marginTop: spacing.stackGap },
  listCard: { overflow: 'hidden' },
  download: { marginTop: spacing.md },
});
