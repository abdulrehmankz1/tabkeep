import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExpenseDayList, groupByDay } from '../src/components/expenses/ExpenseDayList';
import { ExpenseListShareControl } from '../src/components/ExpenseListShareCard';
import { Icon } from '../src/components/icons';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { formatPercent, labelForIso, sharePercents } from '../src/components/reports/format';
import { useTodayKey } from '../src/components/home/useTodayKey';
import { AppText, EmptyState, ScreenHeader, splitAmount, SummaryCard } from '../src/components/ui';
import { useLanguage, useT } from '../src/i18n';
import { groupCategoryTotals } from '../src/lib/categories';
import { formatAmount } from '../src/lib/money';
import { isInMonth, monthYearLabel } from '../src/lib/monthFilter';
import { safePush } from '../src/lib/navGuard';
import { useCategoryResolver } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, useTheme } from '../src/theme';

export default function ExpenseList() {
  const { month, category, date } = useLocalSearchParams<{ month?: string; category?: string; date?: string }>();
  const allExpenses = useExpensesStore((s) => s.expenses);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const resolveCategory = useCategoryResolver();
  const todayKey = useTodayKey();
  const monthOffset = Math.max(0, Number(month) || 0);
  const byCategory = !!category;

  const matched = useMemo(() => {
    const list = allExpenses.filter((e) => {
      if (e.deletedAt) return false;
      if (category) return e.category === category && isInMonth(e.date, monthOffset);
      if (date) return e.date === date;
      return false;
    });
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [allExpenses, category, date, monthOffset]);

  const sections = useMemo(
    () => groupByDay(matched, (iso) => labelForIso(iso, language)),
    [matched, language],
  );

  const total = matched.reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const average = matched.length ? Math.round(total / matched.length / 100) * 100 : 0;
  const contextTotal = useMemo(() => {
    const inContext = (e: (typeof allExpenses)[number]) => {
      if (e.deletedAt) return false;
      if (category) return isInMonth(e.date, monthOffset);
      if (date) return e.date.slice(0, 7) === date.slice(0, 7);
      return false;
    };
    return allExpenses.filter(inContext).reduce((sum, e) => sum + Math.abs(e.amount), 0);
  }, [allExpenses, category, date, monthOffset]);
  const categoryShare = useMemo(() => {
    if (!category) return null;
    const inMonth = allExpenses.filter((e) => !e.deletedAt && isInMonth(e.date, monthOffset));
    const groups = groupCategoryTotals(inMonth);
    const index = groups.findIndex((g) => g.name === category);
    if (index < 0) return null;
    return sharePercents(groups.map((g) => g.total))[index];
  }, [allExpenses, category, monthOffset]);
  const share = contextTotal > 0 ? total / contextTotal : 0;
  const sharePct = formatPercent(total, contextTotal, categoryShare ?? Math.round(share * 100));
  const meta = category ? resolveCategory(category) : undefined;
  const title = meta?.label ?? (date ? labelForIso(date, language) : undefined) ?? t('reports.list.title');
  const subtitle = byCategory ? monthYearLabel(monthOffset) : t('reports.list.dailySpending');

  const totalParts = splitAmount(total);
  const header = (
    <FadeInUpView style={styles.summary}>
      <SummaryCard
        testID="expense-list-summary"
        layout="compact"
        leading={<Icon name={meta?.icon ?? 'calendar'} size={20} color={colors.textPrimary} />}
        eyebrow={title}
        trailing={subtitle}
        valuePrefix={totalParts.symbol}
        value={totalParts.number}
        stats={[
          { key: 'count', label: t('reports.list.expense', { count: matched.length }), value: String(matched.length) },
          { key: 'average', label: t('reports.list.average'), value: formatAmount(average) },
          { key: 'share', label: t('reports.list.ofMonth'), value: sharePct },
        ]}
      />
    </FadeInUpView>
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        title={title}
        backLabel={t('reports.list.goBack')}
        right={<ExpenseListShareControl expenses={matched} periodLabel={`${title} · ${subtitle}`} />}
      />
      <ExpenseDayList
        sections={sections}
        header={header}
        revealOffset={1}
        empty={
          date && !category ? (
            <EmptyState
              icon="receipt"
              title={t(date === todayKey ? 'home.today.emptyTitle' : 'home.day.emptyTitle')}
              body={t('home.today.emptyBody')}
              ctaLabel={t('home.today.addExpense')}
              onPress={() => safePush('/add-expense')}
              style={styles.empty}
            />
          ) : (
            <AppText variant="caption" tone="tertiary" align="center">
              {t('reports.list.noneFound')}
            </AppText>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  summary: { marginTop: spacing.sm },
  empty: { paddingTop: spacing.xl },
});
