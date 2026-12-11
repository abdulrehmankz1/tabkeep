import { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTodayKey } from '../src/components/home/useTodayKey';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { DailyStrip } from '../src/components/reports/DailyStrip';
import { labelForIso } from '../src/components/reports/format';
import { AmountText, AppText, Card, EmptyState, Row, ScreenHeader } from '../src/components/ui';
import { useLanguage, useT } from '../src/i18n';
import { dailyAverageBreakdown, dayListRoute, spendTotalsByDate, type DayTotal } from '../src/lib/dailySpend';
import { formatAmount } from '../src/lib/money';
import { monthYearLabel } from '../src/lib/monthFilter';
import { safePush } from '../src/lib/navGuard';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, radius, spacing, useTheme } from '../src/theme';

function openDay(date: string) {
  safePush(dayListRoute(date));
}

export default function DailyAverage() {
  const expenses = useExpensesStore((s) => s.expenses);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const todayKey = useTodayKey();
  const data = useMemo(() => dailyAverageBreakdown(expenses, todayKey), [expenses, todayKey]);
  const chartTotals = useMemo(() => spendTotalsByDate(expenses), [expenses]);
  const days = t(data.daysCounted === 1 ? 'home.avg.days.one' : 'home.avg.days.other', { count: data.daysCounted });

  function dayRow(key: string, title: string, day: DayTotal | null, last?: boolean) {
    if (!day) return <Row key={key} title={title} value="—" last={last} />;
    const label = labelForIso(day.date, language);
    return (
      <Row
        key={key}
        title={title}
        meta={label}
        value={formatAmount(day.total)}
        chevron
        last={last}
        onPress={() => openDay(day.date)}
        accessibilityLabel={t('home.avg.dayRowA11y', { title, label, amount: formatAmount(day.total) })}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader title={t('home.dailyAverage')} backLabel={t('reports.list.goBack')} />
      {data.monthTotal === 0 ? (
        <EmptyState
          icon="chart"
          title={t('home.avg.emptyTitle')}
          body={t('home.avg.emptyBody')}
          ctaLabel={t('home.today.addExpense')}
          onPress={() => safePush('/add-expense')}
          style={styles.gutter}
        />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <FadeInUpView index={0} style={[styles.summary, { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft }]}>
            <AppText variant="meta" tone="secondary" numberOfLines={1}>
              {monthYearLabel(0, language)}
            </AppText>
            <AmountText amount={data.average} tone="neutral" role="numericLarge" fit style={styles.amount} />
            <AppText variant="caption" tone="secondary" style={styles.formula}>
              {t('home.avg.formula', { total: formatAmount(data.monthTotal), days })}
            </AppText>
          </FadeInUpView>

          <FadeInUpView index={1}>
            <Card style={styles.block}>
              <Row title={t('home.avg.daysCounted')} value={t('home.dayOf', { day: data.daysCounted, total: data.daysInMonth })} />
              <Row title={t('home.avg.monthTotal')} value={formatAmount(data.monthTotal)} />
              <Row title={t('home.avg.activeDays')} value={String(data.activeDays)} />
              {dayRow('high', t('home.avg.highest'), data.highest)}
              {dayRow('low', t('home.avg.lowest'), data.lowest, true)}
            </Card>
          </FadeInUpView>

          <FadeInUpView index={2}>
            <Card divided={false} padded style={styles.block}>
              <DailyStrip
                monthOffset={0}
                totalsByDate={chartTotals}
                todayKey={todayKey}
                onOpenDay={openDay}
                title={t('home.avg.perDay')}
              />
            </Card>
          </FadeInUpView>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  gutter: { paddingHorizontal: spacing.screen },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  summary: {
    marginTop: spacing.sm,
    padding: spacing.screen,
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
  },
  amount: { marginTop: spacing.sm },
  formula: { marginTop: spacing.xs },
  block: { marginTop: spacing.stackGap },
});
