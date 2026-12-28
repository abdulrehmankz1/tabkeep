import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { useLanguage, useT } from '../src/i18n';
import { EntranceView } from '../src/components/motion/EntranceView';
import { RevealView } from '../src/components/motion/RevealView';
import { useFirstReveal, useMonthSwap } from '../src/components/motion/useFirstReveal';
import { CategoryBarRow } from '../src/components/reports/CategoryBarRow';
import { formatPercent, labelForIso, sharePercents } from '../src/components/reports/format';
import { SectionHead } from '../src/components/reports/SectionHead';
import { LabRibbon } from '../src/components/charts/lab/LabRibbon';
import {
  ActionButton,
  AmountText,
  AppText,
  Card,
  HeroNumber,
  MonthSwitcher,
  ScreenHeader,
} from '../src/components/ui';
import { groupCategoryTotals } from '../src/lib/categories';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { isInMonth, monthName, monthYearLabel } from '../src/lib/monthFilter';
import { safePush } from '../src/lib/navGuard';
import { shareImageFile, showShareError } from '../src/lib/shareFile';
import { spendTrend } from '../src/lib/trend';
import { useCategoryResolver } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../src/theme';

export default function ReportDetail() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const resolveCategory = useCategoryResolver();
  const [offset, setOffset] = useState(() => Math.max(0, Number(month) || 0));
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const reveal = useFirstReveal();
  const swap = useMonthSwap(offset);

  const allExpenses = useExpensesStore((s) => s.expenses);
  const expenses = useMemo(() => allExpenses.filter((e) => !e.deletedAt), [allExpenses]);
  const monthExpenses = useMemo(
    () => expenses.filter((e) => isInMonth(e.date, offset)),
    [expenses, offset],
  );
  const lastMonthTotal = useMemo(
    () =>
      expenses
        .filter((e) => isInMonth(e.date, offset + 1))
        .reduce((sum, e) => sum + Math.abs(e.amount), 0),
    [expenses, offset],
  );

  const categories = useMemo(
    () =>
      groupCategoryTotals(monthExpenses).map(({ name, total }) => {
        const { label, color } = resolveCategory(name);
        return { name, total, label, color };
      }),
    [monthExpenses, resolveCategory],
  );
  const monthTotal = categories.reduce((sum, c) => sum + c.total, 0);
  const percents = useMemo(() => sharePercents(categories.map((c) => c.total)), [categories]);
  const maxShare = monthTotal > 0 && categories.length > 0 ? categories[0].total / monthTotal : 1;
  const cardBg = { backgroundColor: colors.bgSurface };
  const trend = spendTrend(monthTotal, lastMonthTotal, monthName(offset + 1, language), language);

  const biggestDay = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const e of monthExpenses)
      byDate.set(e.date, (byDate.get(e.date) ?? 0) + Math.abs(e.amount));
    let best: { date: string; total: number } | null = null;
    for (const [date, total] of byDate) if (!best || total > best.total) best = { date, total };
    return best;
  }, [monthExpenses]);

  async function handleShare() {
    if (!cardRef.current || sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 0.95 });
      await shareImageFile(uri, `report-${monthYearLabel(offset, 'en')}`, t('share.image'));
    } catch (error) {
      showShareError(error);
    } finally {
      setSharing(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.bgPrimary }]}
      edges={['top', 'bottom']}
    >
      <ScreenHeader title={t('reports.detail.title', { month: monthName(offset, language) })} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <MonthSwitcher
          style={[
            styles.switcher,
            { backgroundColor: colors.bgSurface, borderColor: colors.border },
          ]}
          label={monthYearLabel(offset, language)}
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

        <View
          ref={cardRef}
          collapsable={false}
          style={[styles.capture, { backgroundColor: colors.bgPrimary }]}
        >
          <EntranceView key={offset} {...swap} enabled={!reveal && swap.enabled} style={styles.stack}>
            <RevealView index={0} enabled={reveal}>
              <Card divided={false} style={[styles.heroCard, cardBg]}>
                <AppText variant="meta" tone="secondary" numberOfLines={1}>
                  {t('reports.spentIn', { month: monthName(offset, language) })}
                </AppText>
                <HeroNumber amount={monthTotal} style={styles.hero} />
                {trend ? (
                  <AppText variant="caption" tone="secondary" style={styles.trend}>
                    {trend.text}
                  </AppText>
                ) : null}
                {categories.length === 0 ? (
                  <AppText variant="caption" tone="secondary" style={styles.trend}>
                    {t('reports.noExpensesIn', { month: monthYearLabel(offset, language) })}
                  </AppText>
                ) : null}
              </Card>
            </RevealView>

            {categories.length > 0 ? (
              <>
                <RevealView index={1} enabled={reveal}>
                  <LabRibbon
                    totalText={formatAmount(monthTotal)}
                    items={categories.map((c, i) => {
                      const amount = formatAmount(c.total);
                      const percent = formatPercent(c.total, monthTotal, percents[i]);
                      return {
                        key: c.name,
                        label: c.label,
                        amountText: amount,
                        percentText: percent,
                        value: c.total,
                        color: c.color,
                        accessibilityLabel: t('reports.categoryA11y', {
                          name: c.label,
                          amount,
                          percent: percent.replace('%', ''),
                        }),
                        onPress: () =>
                          safePush(
                            `/expense-list?month=${offset}&category=${encodeURIComponent(c.name)}`,
                          ),
                      };
                    })}
                    footerLeft={t(
                      monthExpenses.length === 1 ? 'reports.entries.one' : 'reports.entries.other',
                      {
                        count: monthExpenses.length,
                      },
                    )}
                    footerRight={t(
                      categories.length === 1
                        ? 'reports.categories.one'
                        : 'reports.categories.other',
                      {
                        count: categories.length,
                      },
                    )}
                  />
                </RevealView>

                <RevealView index={2} enabled={reveal} style={styles.section}>
                  <SectionHead title={t('reports.detail.topCategories')} style={styles.sectionHead} />
                  <Card divided={false} style={[styles.listCard, cardBg]}>
                    {categories.map((c, i) => (
                      <CategoryBarRow
                        key={c.name}
                        label={c.label}
                        total={c.total}
                        share={monthTotal > 0 ? c.total / monthTotal : 0}
                        maxShare={maxShare}
                        pctText={formatPercent(c.total, monthTotal, percents[i])}
                        color={c.color}
                        index={i}
                        reveal={reveal}
                        onPress={() =>
                          safePush(
                            `/expense-list?month=${offset}&category=${encodeURIComponent(c.name)}`,
                          )
                        }
                      />
                    ))}
                  </Card>
                </RevealView>
              </>
            ) : null}

            {biggestDay ? (
              <RevealView index={3} enabled={reveal}>
                <Card divided={false} style={[styles.biggest, cardBg]}>
                  <View style={styles.biggestText}>
                    <AppText variant="meta" tone="tertiary">
                      {t('reports.detail.biggestDay')}
                    </AppText>
                    <AppText variant="bodyMedium">{labelForIso(biggestDay.date, language)}</AppText>
                  </View>
                  <AmountText amount={biggestDay.total} tone="neutral" role="numeric" />
                </Card>
              </RevealView>
            ) : null}
          </EntranceView>
        </View>

        <ActionButton
          style={styles.share}
          icon="share"
          label={sharing ? t('reports.detail.preparing') : t('reports.detail.share')}
          loading={sharing}
          onPress={handleShare}
        />
        <ActionButton
          style={styles.share}
          variant="secondary"
          icon="download"
          label={t('export.monthPdf')}
          onPress={() => {
            haptics.tap();
            safePush(`/export-report?month=${offset}`);
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.section },
  switcher: {
    alignSelf: 'center',
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    minHeight: minTouchTarget,
  },
  capture: { paddingVertical: spacing.md },
  stack: { gap: spacing.md },
  section: { gap: spacing.sm },
  sectionHead: { marginTop: 0, minHeight: 0 },
  heroCard: { padding: spacing.screen },
  hero: { marginTop: spacing.sm },
  trend: { marginTop: spacing.sm },
  listCard: { overflow: 'hidden' },
  biggest: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 64,
    padding: spacing.screen,
  },
  biggestText: { flexShrink: 1, gap: 2 },
  share: { marginTop: spacing.sm },
});
