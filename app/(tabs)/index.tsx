import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useLanguage, useT } from '../../src/i18n';
import { ErrorState } from '../../src/components/ErrorState';
import { SyncStatusPill } from '../../src/components/SyncStatusPill';
import { HomeLoadingSkeleton } from '../../src/components/HomeLoadingSkeleton';
import { BanknoteHero } from '../../src/components/home/BanknoteHero';
import { CategoryLedger } from '../../src/components/home/CategoryLedger';
import { RecentRow } from '../../src/components/home/RecentRow';
import { TodayStub } from '../../src/components/home/TodayStub';
import type { HomeCategory } from '../../src/components/home/types';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { sharePercents } from '../../src/components/reports/format';
import { groupCategoryTotals } from '../../src/lib/categories';
import { dateFromIso, dayLabelForIso, shortMonth } from '../../src/lib/dateGroup';
import { isInMonth, monthName, monthYearLabel } from '../../src/lib/monthFilter';
import { safePush } from '../../src/lib/navGuard';
import { useMockRefresh } from '../../src/lib/useMockRefresh';
import { useCategoryResolver } from '../../src/store/useCategoriesStore';
import { confirmMoveToBin, useExpensesStore } from '../../src/store/useExpensesStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { minTouchTarget, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';

type Status = 'loading' | 'success' | 'error';

export default function Home() {
  const allExpenses = useExpensesStore((s) => s.expenses);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const resolveCategory = useCategoryResolver();
  const todayKey = useTodayKey();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [status, setStatus] = useState<Status>('loading');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const { refreshing, onRefresh } = useMockRefresh();

  useEffect(() => {
    const timer = setTimeout(() => setStatus('success'), 500);
    return () => clearTimeout(timer);
  }, []);

  function retry() {
    setStatus('loading');
    setTimeout(() => setStatus('success'), 500);
  }

  const expenses = useMemo(() => allExpenses.filter((e) => !e.deletedAt), [allExpenses]);
  const recent = useMemo(
    () =>
      [...expenses]
        .sort((a, b) => b.date.localeCompare(a.date) || (b.occurredAt ?? 0) - (a.occurredAt ?? 0))
        .slice(0, 4),
    [expenses],
  );
  const thisMonthExpenses = useMemo(() => expenses.filter((e) => isInMonth(e.date)), [expenses]);

  const categoryBreakdown = useMemo<HomeCategory[]>(() => {
    const groups = groupCategoryTotals(thisMonthExpenses);
    const percents = sharePercents(groups.map((g) => g.total));
    return groups.map(({ name, total }, i) => {
      const meta = resolveCategory(name);
      return { name, total, pct: percents[i], color: meta.color, label: meta.label, icon: meta.icon };
    });
  }, [thisMonthExpenses, resolveCategory]);

  const monthTotal = categoryBreakdown.reduce((sum, c) => sum + c.total, 0);
  const todayTotal = useMemo(
    () => expenses.filter((e) => e.date === todayKey).reduce((sum, e) => sum + Math.abs(e.amount), 0),
    [expenses, todayKey],
  );

  const selected = categoryBreakdown.find((c) => c.name === selectedName) ?? null;
  const toggleCategory = useCallback((name: string) => setSelectedName((cur) => (cur === name ? null : name)), []);

  const today = dateFromIso(todayKey) ?? new Date();
  const dayOfMonth = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthLabel = monthName(0, language);
  const serial = t('home.serial', { month: today.getMonth() + 1, year: today.getFullYear() });
  const todayLabel = `${t('home.today')} · ${t(`dates.weekdayShort.${today.getDay()}`)} ${dayOfMonth} ${shortMonth(today.getMonth() + 1, language)}`;

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <HomeLoadingSkeleton />
      </SafeAreaView>
    );
  }

  if (status === 'error') {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ErrorState body={t('home.errorBody')} onRetry={retry} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={recent}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />
        }
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {monthYearLabel(0, language)}
              </Text>
              <SyncStatusPill />
            </View>

            <BanknoteHero
              categories={categoryBreakdown}
              monthTotal={monthTotal}
              monthLabel={monthLabel}
              serial={serial}
              entryCount={thisMonthExpenses.length}
              dayOfMonth={dayOfMonth}
              daysInMonth={daysInMonth}
              selected={selected}
              onSelect={toggleCategory}
            />

            <CategoryLedger
              categories={categoryBreakdown}
              monthTotal={monthTotal}
              selectedName={selected?.name ?? null}
              onSelect={toggleCategory}
            />

            <TodayStub label={todayLabel} total={todayTotal} />

            <View style={styles.recentHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {t('home.recent')}
              </Text>
              <Pressable
                onPress={() => safePush('/history')}
                style={styles.seeAllHit}
                accessibilityRole="link"
              >
                <Text style={styles.seeAll}>{t('home.seeAll')}</Text>
              </Pressable>
            </View>
          </>
        }
        renderItem={({ item, index }) => {
          const meta = resolveCategory(item.category);
          const newDay = index === 0 || recent[index - 1].date !== item.date;
          const next = recent[index + 1];
          return (
            <Animated.View entering={FadeIn.duration(220).delay(Math.min(index, 6) * 40)}>
              <RecentRow
                note={item.note}
                time={item.time}
                amount={item.amount}
                icon={meta.icon}
                color={meta.color}
                dayLabel={newDay ? dayLabelForIso(item.date, language) : null}
                first={index === 0}
                last={index === recent.length - 1}
                lastOfDay={!!next && next.date !== item.date}
                onPress={() => safePush(`/expense/${item.id}`)}
                onLongPress={() => confirmMoveToBin(item.id, item.note)}
              />
            </Animated.View>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>{t('home.empty')}</Text>}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    list: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + spacing.xs,
      paddingBottom: spacing.xl,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: minTouchTarget,
      marginBottom: spacing.sm + spacing.xs,
    },
    title: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    recentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      minHeight: spacing.lg,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      ...textStyles.title,
      color: colors.textPrimary,
    },
    seeAllHit: {
      minHeight: minTouchTarget,
      justifyContent: 'center',
      marginVertical: -10,
    },
    seeAll: {
      ...textStyles.button,
      fontSize: 14,
      color: colors.brand,
    },
    empty: {
      ...textStyles.caption,
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.lg,
    },
  });
