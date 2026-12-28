import { router } from 'expo-router';
import { type ReactNode, useMemo, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage, useT } from '../../src/i18n';
import { LabRibbon } from '../../src/components/charts/lab/LabRibbon';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import { ACCOUNTS_ROUTE, FinanceFacts, INCOME_LIST_ROUTE } from '../../src/components/home/FinanceFacts';
import { Masthead } from '../../src/components/home/Masthead';
import { groupRecentByDay, spendSummary } from '../../src/components/home/recent';
import { RecentDays } from '../../src/components/home/RecentDays';
import { SectionHead } from '../../src/components/home/SectionHead';
import { SpendFacts } from '../../src/components/home/SpendFacts';
import { SpendHero } from '../../src/components/home/SpendHero';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { HomeSkeleton } from '../../src/components/skeleton/ScreenSkeletons';
import { SkeletonSwap } from '../../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../../src/components/skeleton/useScreenStatus';
import { formatPercent, sharePercents } from '../../src/components/reports/format';
import { AppText, EmptyState, ErrorState, SyncDot, useTabBarSpace } from '../../src/components/ui';
import { groupCategoryTotals } from '../../src/lib/categories';
import { DAILY_AVERAGE_ROUTE, dayListRoute } from '../../src/lib/dailySpend';
import { incomeTotalForMonth } from '../../src/lib/incomeTotals';
import { formatAmount } from '../../src/lib/money';
import { daysForAverage, isInMonth, monthName, monthYearLabel } from '../../src/lib/monthFilter';
import { safePush } from '../../src/lib/navGuard';
import { useMockRefresh } from '../../src/lib/useMockRefresh';
import { useScrollToTopOnBlur } from '../../src/lib/useScrollToTopOnBlur';
import { useCategoryResolver } from '../../src/store/useCategoriesStore';
import { useTotalAvailable } from '../../src/store/financeSelectors';
import { useExpensesStore } from '../../src/store/useExpensesStore';
import { useIncomeStore } from '../../src/store/useIncomeStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { spacing, useTheme } from '../../src/theme';

const RECENT_LIMIT = 5;
const CATEGORY_LIMIT = 6;

export default function Home() {
  const allExpenses = useExpensesStore((s) => s.expenses);
  const incomes = useIncomeStore((s) => s.incomes);
  const available = useTotalAvailable();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const todayKey = useTodayKey();
  const bottom = useTabBarSpace();
  const resolveCategory = useCategoryResolver();
  const { status, retry } = useScreenStatus();
  const { refreshing, onRefresh } = useMockRefresh();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTopOnBlur(scrollRef);

  const expenses = useMemo(() => allExpenses.filter((e) => !e.deletedAt), [allExpenses]);
  const monthPrefix = todayKey.slice(0, 7);
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.date.startsWith(monthPrefix)),
    [expenses, monthPrefix],
  );
  const summary = useMemo(
    () => spendSummary(expenses, todayKey, (date) => isInMonth(date)),
    [expenses, todayKey],
  );
  const recentDays = useMemo(() => groupRecentByDay(expenses, RECENT_LIMIT), [expenses]);
  const categories = useMemo(() => {
    const totals = groupCategoryTotals(monthExpenses);
    const percents = sharePercents(totals.map((c) => c.total));
    const sum = totals.reduce((a, c) => a + c.total, 0);
    return totals.slice(0, CATEGORY_LIMIT).map((c, i) => {
      const { label, color } = resolveCategory(c.name);
      const amountText = formatAmount(c.total);
      const percentText = formatPercent(c.total, sum, percents[i]);
      return {
        key: c.name,
        label,
        amountText,
        percentText,
        value: c.total,
        color,
        accessibilityLabel: t('reports.categoryA11y', {
          name: label,
          amount: amountText,
          percent: percentText.replace('%', ''),
        }),
        onPress: () => safePush(`/expense-list?month=0&category=${encodeURIComponent(c.name)}`),
      };
    });
  }, [monthExpenses, resolveCategory, t]);

  const earned = useMemo(() => incomeTotalForMonth(incomes, monthPrefix), [incomes, monthPrefix]);
  const hasIncome = useMemo(() => incomes.some((i) => !i.deletedAt), [incomes]);
  const financeFacts = (
    <FinanceFacts
      earned={earned}
      available={available}
      onOpenEarned={() => safePush(INCOME_LIST_ROUTE)}
      onOpenAvailable={() => safePush(ACCOUNTS_ROUTE)}
    />
  );

  const isEmpty = expenses.length === 0;
  const month = monthName(0, language);
  const daysInMonth = new Date(Number(monthPrefix.slice(0, 4)), Number(monthPrefix.slice(5, 7)), 0).getDate();
  const dailyAverage = Math.round(summary.month / Math.max(1, daysForAverage(0)) / 100) * 100;

  const header = <Masthead label={monthYearLabel(0, language)} right={<SyncDot />} />;

  function screen(body: ReactNode) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        {header}
        {body}
      </SafeAreaView>
    );
  }

  if (status === 'error') return screen(<ErrorState body={t('home.errorBody')} onRetry={retry} />);

  return screen(
    <SkeletonSwap loading={status === 'loading'} skeleton={<HomeSkeleton />}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textTertiary} />}
      >
        {isEmpty ? (
          <>
            {hasIncome ? <FadeInUpView index={0}>{financeFacts}</FadeInUpView> : null}
            <EmptyState icon="wallet" title={t('home.empty.title')} body={t('home.empty.body')} />
          </>
        ) : (
          <>
            <FadeInUpView index={0}>
              <LabRibbon
                totalText={formatAmount(summary.month)}
                header={
                  <SpendHero
                    month={month}
                    monthTotal={summary.month}
                    todayTotal={summary.today}
                    onPress={() => router.navigate('/reports')}
                  />
                }
                items={categories}
                footerLeft={t(summary.count === 1 ? 'reports.entries.one' : 'reports.entries.other', {
                  count: summary.count,
                })}
                footerRight={t('home.dayOf', { day: daysForAverage(0), total: daysInMonth })}
              />
            </FadeInUpView>
            <FadeInUpView index={1}>
              <SpendFacts
                todayTotal={summary.today}
                dailyAverage={dailyAverage}
                onOpenToday={() => safePush(dayListRoute(todayKey))}
                onOpenAverage={() => safePush(DAILY_AVERAGE_ROUTE)}
              />
            </FadeInUpView>
            <FadeInUpView index={2}>{financeFacts}</FadeInUpView>
            <FadeInUpView index={3}>
              <SectionHead
                title={t('home.recent')}
                right={
                  recentDays.length > 0 ? (
                    <Pressable
                      onPress={() => safePush('/history')}
                      hitSlop={{ left: 8, right: 8 }}
                      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={t('home.seeAll')}
                    >
                      <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant="label" tone="secondary" style={styles.linkText}>
                        {t('home.seeAll')}
                      </AppText>
                    </Pressable>
                  ) : undefined
                }
              />
              {recentDays.length === 0 ? (
                <AppText variant="caption" tone="secondary" style={styles.note}>
                  {t('home.noExpenses')}
                </AppText>
              ) : (
                <RecentDays days={recentDays} />
              )}
            </FadeInUpView>
          </>
        )}
      </ScrollView>
    </SkeletonSwap>,
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm, flexGrow: 1 },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center' },
  linkText: { textDecorationLine: 'underline' },
  note: { paddingHorizontal: spacing.xs },
  pressed: { opacity: 0.6 },
});
