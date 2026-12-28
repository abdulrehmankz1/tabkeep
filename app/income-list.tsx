import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { IncomeRow } from '../src/components/income/IncomeRow';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { labelForIso } from '../src/components/reports/format';
import { IncomeListSkeleton } from '../src/components/skeleton/IncomeSkeletons';
import { SkeletonSwap } from '../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../src/components/skeleton/useScreenStatus';
import {
  Card,
  EmptyState,
  GroupHeader,
  IconButton,
  MonthSwitcher,
  ScreenHeader,
  splitAmount,
  SummaryCard,
} from '../src/components/ui';
import { useLanguage, useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { groupIncomesByDay, monthKeyForOffset } from '../src/lib/incomeForm';
import { incomesInMonth } from '../src/lib/incomeTotals';
import { formatAmount } from '../src/lib/money';
import { monthName, monthYearLabel } from '../src/lib/monthFilter';
import { safePush } from '../src/lib/navGuard';
import { useAccountsStore } from '../src/store/useAccountsStore';
import { useIncomeCategoryResolver } from '../src/store/useIncomeCategoriesStore';
import { deleteIncomeWithUndo, useIncomeStore } from '../src/store/useIncomeStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../src/theme';

export default function IncomeList() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const resolve = useIncomeCategoryResolver();
  const incomes = useIncomeStore((s) => s.incomes);
  const hydrated = useIncomeStore((s) => s.hydrated);
  const accounts = useAccountsStore((s) => s.accounts);
  const { status } = useScreenStatus(hydrated);
  const [offset, setOffset] = useState(() => Math.max(0, Number(month) || 0));

  const monthKey = monthKeyForOffset(offset);
  const items = useMemo(() => incomesInMonth(incomes, monthKey), [incomes, monthKey]);
  const sections = useMemo(() => groupIncomesByDay(items), [items]);
  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const total = items.reduce((sum, i) => sum + Math.abs(i.amount), 0);
  const average = items.length ? Math.round(total / items.length) : 0;
  const biggest = items.reduce((max, i) => Math.max(max, Math.abs(i.amount)), 0);
  const parts = splitAmount(total);
  const monthLabel = monthYearLabel(offset, language);
  const hasAny = incomes.some((i) => !i.deletedAt);

  const addIncome = () => {
    haptics.tap();
    safePush('/add-income');
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        title={t('income.list.title')}
        right={
          <IconButton
            icon="plus"
            accessibilityLabel={t('income.list.addA11y')}
            onPress={addIncome}
          />
        }
      />
      <SkeletonSwap loading={status === 'loading'} skeleton={<IncomeListSkeleton />}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
          showsVerticalScrollIndicator={false}
        >
          {!hasAny ? (
            <EmptyState
              icon="wallet"
              title={t('income.list.emptyTitle')}
              body={t('income.list.emptyBody')}
              ctaLabel={t('income.list.add')}
              onPress={addIncome}
              style={styles.empty}
            />
          ) : (
            <>
              <MonthSwitcher
                compact
                style={[
                  styles.switcher,
                  { backgroundColor: colors.bgSurface, borderColor: colors.border },
                ]}
                label={monthLabel}
                onPrev={() => {
                  haptics.select();
                  setOffset((o) => o + 1);
                }}
                onNext={() => {
                  haptics.select();
                  setOffset((o) => Math.max(0, o - 1));
                }}
                nextDisabled={offset === 0}
              />
              <FadeInUpView>
                <SummaryCard
                  testID="income-list-summary"
                  layout="compact"
                  tone="in"
                  leading={<Icon name="wallet" size={20} color={colors.moneyIn} />}
                  eyebrow={t('income.list.title')}
                  trailing={monthLabel}
                  valuePrefix={parts.symbol}
                  value={parts.number}
                  stats={[
                    { key: 'count', label: t('income.list.entries'), value: String(items.length) },
                    {
                      key: 'average',
                      label: t('income.list.average'),
                      value: formatAmount(average),
                    },
                    {
                      key: 'biggest',
                      label: t('income.list.biggest'),
                      value: formatAmount(biggest),
                    },
                  ]}
                />
              </FadeInUpView>
              {sections.length === 0 ? (
                <EmptyState
                  icon="calendar"
                  title={t('income.list.emptyMonth', { month: monthName(offset, language) })}
                  body={t('income.list.emptyBody')}
                  ctaLabel={t('income.list.add')}
                  onPress={addIncome}
                  style={styles.empty}
                />
              ) : (
                sections.map((section) => (
                  <View key={section.key} testID="income-day">
                    <GroupHeader
                      title={labelForIso(section.key, language)}
                      variant="day"
                      total={formatAmount(section.total)}
                      style={styles.groupHead}
                    />
                    <Card
                      style={[
                        styles.card,
                        { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
                      ]}
                    >
                      {section.items.map((income) => {
                        const meta = resolve(income.category);
                        return (
                          <IncomeRow
                            key={income.id}
                            testID={`income-row-${income.id}`}
                            note={income.note}
                            category={meta.label}
                            icon={meta.icon}
                            iconColor={meta.color}
                            accountName={accountName.get(income.accountId)}
                            time={income.time}
                            amount={income.amount}
                            onPress={() => safePush(`/income/${income.id}`)}
                            onLongPress={() => deleteIncomeWithUndo(income.id)}
                          />
                        );
                      })}
                    </Card>
                  </View>
                ))
              )}
            </>
          )}
        </ScrollView>
      </SkeletonSwap>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    flexGrow: 1,
  },
  switcher: {
    alignSelf: 'center',
    marginBottom: spacing.stackGap,
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    minHeight: minTouchTarget,
  },
  groupHead: {
    marginBottom: 0,
    paddingTop: spacing.sm,
  },
  card: { borderRadius: radius.card, borderWidth: borderWidth.hairline },
  empty: { paddingTop: spacing.xl },
});
