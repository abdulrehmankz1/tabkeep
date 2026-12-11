import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALL_CATEGORIES, CategoryFilterDropdown } from '../src/components/CategoryFilterDropdown';
import { ExpenseDayList, groupByDay } from '../src/components/expenses/ExpenseDayList';
import { ExpenseListShareControl } from '../src/components/ExpenseListShareCard';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { PageTitle, SurfaceCard } from '../src/components/settings/SettingsList';
import { AmountText, AppText, MonthSwitcher, ScreenHeader } from '../src/components/ui';
import { useLanguage, useT } from '../src/i18n';
import { listCategoryNames } from '../src/lib/categories';
import { dayLabelForIso } from '../src/lib/dateGroup';
import { isInMonth, monthYearLabel } from '../src/lib/monthFilter';
import { useCustomCategories } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, useTheme } from '../src/theme';

const ALL = ALL_CATEGORIES;

export default function History() {
  const allExpenses = useExpensesStore((s) => s.expenses);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const customCategories = useCustomCategories();
  const [monthOffset, setMonthOffset] = useState(0);
  const [activeCategory, setActiveCategory] = useState(ALL);

  const categoryNames = useMemo(
    () => [
      ALL,
      ...listCategoryNames(
        customCategories,
        allExpenses.filter((e) => !e.deletedAt).map((e) => e.category),
      ),
    ],
    [customCategories, allExpenses],
  );

  const sections = useMemo(() => {
    const inMonth = allExpenses.filter((e) => !e.deletedAt && isInMonth(e.date, monthOffset));
    const filtered =
      activeCategory === ALL ? inMonth : inMonth.filter((e) => e.category === activeCategory);
    const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));
    return groupByDay(sorted, (iso) => dayLabelForIso(iso, language));
  }, [activeCategory, allExpenses, monthOffset, language]);

  const shareExpenses = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const periodLabel = monthYearLabel(monthOffset);

  const total = useMemo(() => sections.reduce((sum, sec) => sum + sec.total, 0), [sections]);

  const header = (
    <View>
      <PageTitle title={t('account.history')} />
      <MonthSwitcher
        label={periodLabel}
        onPrev={() => setMonthOffset((o) => o + 1)}
        onNext={() => setMonthOffset((o) => Math.max(0, o - 1))}
        nextDisabled={monthOffset === 0}
        style={styles.month}
      />
      <FadeInUpView index={0}>
        <SurfaceCard padded style={styles.summary}>
          <AppText variant="label" tone="secondary">
            {t('reports.entries', { count: shareExpenses.length })}
          </AppText>
          <AmountText amount={total} tone="neutral" role="numericLarge" arrow={false} />
        </SurfaceCard>
      </FadeInUpView>
      <FadeInUpView index={1} style={styles.filters}>
        <CategoryFilterDropdown
          value={activeCategory}
          categories={categoryNames}
          onChange={setActiveCategory}
        />
      </FadeInUpView>
    </View>
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        backLabel={t('reports.list.goBack')}
        right={<ExpenseListShareControl expenses={shareExpenses} periodLabel={periodLabel} />}
      />
      <ExpenseDayList
        sections={sections}
        header={header}
        revealOffset={2}
        empty={
          <AppText variant="caption" tone="tertiary" align="center">
            {activeCategory === ALL
              ? t('reports.list.noneFound')
              : t('reports.history.noneInCategory')}
          </AppText>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  summary: { marginTop: spacing.md, gap: spacing.xs, padding: spacing.screen },
  month: { justifyContent: 'flex-start', marginTop: spacing.sm },
  filters: { marginTop: spacing.md },
});
