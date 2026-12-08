import * as Sharing from 'expo-sharing';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';
import { useLanguage, useT } from '../src/i18n';
import { Icon } from '../src/components/icons';
import { formatPercent, labelForIso, sharePercents } from '../src/components/reports/format';
import { AmountCell, DashedLine, Guilloche, Leader, Money, MonthStepper, ScreenHeader } from '../src/components/reports/ledger';
import { useCategoryColor } from '../src/components/reports/useCategoryColor';
import { groupCategoryTotals } from '../src/lib/categories';
import { calculateBalance } from '../src/lib/balance';
import { isInMonth, monthName, monthYearLabel } from '../src/lib/monthFilter';
import { spendTrend } from '../src/lib/trend';
import { useCategoryResolver } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { safeBack } from '../src/lib/navGuard';

const EASE = Easing.bezier(...motion.easing);

export default function ReportDetail() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const categoryColor = useCategoryColor();
  const resolveCategory = useCategoryResolver();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const monthOffset = Math.max(0, Number(month) || 0);
  const [offset, setOffset] = useState(monthOffset);
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);

  const allExpenses = useExpensesStore((s) => s.expenses);
  const allPeople = usePeopleStore((s) => s.people);

  const expenses = useMemo(() => allExpenses.filter((e) => !e.deletedAt), [allExpenses]);
  const people = useMemo(() => allPeople.filter((p) => !p.deletedAt), [allPeople]);
  const thisMonthExpenses = useMemo(() => expenses.filter((e) => isInMonth(e.date, offset)), [expenses, offset]);
  const lastMonthExpenses = useMemo(
    () => expenses.filter((e) => isInMonth(e.date, offset + 1)),
    [expenses, offset],
  );

  const categoryBreakdown = useMemo(
    () =>
      groupCategoryTotals(thisMonthExpenses).map(({ name, total }) => {
        const meta = resolveCategory(name);
        return { name, label: meta.label, total, color: meta.color, icon: meta.icon };
      }),
    [thisMonthExpenses, resolveCategory],
  );

  const monthTotal = categoryBreakdown.reduce((sum, c) => sum + c.total, 0);
  const lastMonthTotal = useMemo(
    () => lastMonthExpenses.reduce((sum, e) => sum + Math.abs(e.amount), 0),
    [lastMonthExpenses],
  );
  const percents = useMemo(() => sharePercents(categoryBreakdown.map((c) => c.total)), [categoryBreakdown]);
  const trend = spendTrend(monthTotal, lastMonthTotal, monthName(offset + 1), language);

  const biggestDay = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of thisMonthExpenses) {
      totals.set(e.date, (totals.get(e.date) ?? 0) + Math.abs(e.amount));
    }
    let best: { label: string; total: number } | null = null;
    for (const [date, total] of totals) {
      if (!best || total > best.total) best = { label: labelForIso(date, language), total };
    }
    return best;
  }, [thisMonthExpenses, language]);

  const outstanding = useMemo(() => {
    return people.reduce((sum, p) => sum + calculateBalance(p.entries), 0);
  }, [people]);

  async function handleShare() {
    if (!cardRef.current || sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 0.95 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png' });
      }
    } catch (error) {
      console.error('[report] share failed', error);
    } finally {
      setSharing(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader
        title={t('reports.detail.title', { month: monthName(offset) })}
        onBack={() => safeBack()}
        backLabel={t('reports.list.goBack')}
        right={
          <MonthStepper
            canNext={offset > 0}
            onPrev={() => setOffset((o) => o + 1)}
            onNext={() => setOffset((o) => Math.max(0, o - 1))}
            prevLabel={t('reports.prevMonth')}
            nextLabel={t('reports.nextMonth')}
          />
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View ref={cardRef} collapsable={false} style={styles.card}>
          <Guilloche color={colors.foil} />
          <View style={styles.inset} pointerEvents="none" />
          <View style={styles.totalBlock}>
            <Text style={styles.label}>{monthYearLabel(offset)}</Text>
            <Money value={monthTotal} size={40} style={styles.total} />
            {trend && (
              <View style={[styles.trendPill, { borderColor: trend.good ? colors.moneyIn : colors.moneyOut }]}>
                <Text style={[styles.trendPillText, { color: trend.good ? colors.moneyIn : colors.moneyOut }]}>
                  {trend.text}
                </Text>
              </View>
            )}
          </View>

          {categoryBreakdown.length > 0 && (
            <>
              <View style={styles.strip} accessible accessibilityRole="image" accessibilityLabel={t('reports.spendByCategory')}>
                {categoryBreakdown.map((c, i) => (
                  <View
                    key={c.name}
                    style={[
                      styles.seg,
                      { flexGrow: c.total, backgroundColor: categoryColor(c.name, c.color) },
                      i === 0 && styles.segFirst,
                      i === categoryBreakdown.length - 1 && styles.segLast,
                    ]}
                  />
                ))}
              </View>
              <Text style={[styles.label, styles.sectionLabel]}>{t('reports.detail.topCategories')}</Text>
              {categoryBreakdown.map((c, i) => (
                <Animated.View
                  key={c.name}
                  entering={FadeInDown.delay(Math.min(i, 10) * 45 + 120).duration(420).easing(EASE)}
                  style={[styles.row, i === categoryBreakdown.length - 1 && styles.rowLast]}
                >
                  <View style={[styles.swatch, { backgroundColor: categoryColor(c.name, c.color) }]} />
                  <Text style={styles.rowName} numberOfLines={1}>{c.label}</Text>
                  <Leader />
                  <Text style={styles.pct}>{formatPercent(c.total, monthTotal, percents[i])}</Text>
                  <AmountCell>
                    <Money value={c.total} size={15} style={styles.amt} />
                  </AmountCell>
                </Animated.View>
              ))}
            </>
          )}

          <View style={styles.stub}>
            <View style={styles.stubTop} pointerEvents="none"><DashedLine color={colors.textTertiary} /></View>
            <View style={styles.stubBottom} pointerEvents="none"><DashedLine color={colors.textTertiary} /></View>
            {biggestDay && (
              <View style={styles.metaRow}>
                <View style={styles.metaText}>
                  <Text style={styles.metaLabel}>{t('reports.detail.biggestDay')}</Text>
                  <Text style={styles.metaSub}>{biggestDay.label}</Text>
                </View>
                <AmountCell>
                  <Money value={biggestDay.total} size={15} style={styles.amt} />
                </AmountCell>
              </View>
            )}
            <View style={styles.metaRow}>
              <View style={styles.metaText}>
                <Text style={styles.metaLabel}>{t('reports.detail.outstanding')}</Text>
              </View>
              <AmountCell>
                <Money value={outstanding} size={15} style={[styles.amt, styles.amtStrong]} />
              </AmountCell>
            </View>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [styles.shareButton, pressed && styles.sharePressed, sharing && styles.shareBusy]}
          onPress={handleShare}
          disabled={sharing}
          accessibilityRole="button"
          accessibilityLabel={sharing ? t('reports.detail.preparing') : t('reports.detail.share')}
          accessibilityState={{ busy: sharing, disabled: sharing }}
        >
          <Icon name="share" size={18} color={colors.onBrand} strokeWidth={1.6} />
          <Text style={styles.shareText}>{sharing ? t('reports.detail.preparing') : t('reports.detail.share')}</Text>
        </Pressable>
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
      padding: spacing.md,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xl,
    },
    card: {
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md + 4,
      paddingTop: spacing.md + 4,
      paddingBottom: spacing.md,
    },
    inset: {
      position: 'absolute',
      top: 5,
      left: 5,
      right: 5,
      bottom: 5,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: 11,
    },
    totalBlock: {
      marginBottom: spacing.md,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    total: {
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
      backgroundColor: colors.surface,
    },
    trendPillText: {
      ...textStyles.caption,
      fontFamily: textStyles.listItem.fontFamily,
    },
    strip: {
      flexDirection: 'row',
      gap: 2,
      height: 28,
    },
    seg: {
      flexShrink: 0,
      flexBasis: 0,
      minWidth: 7,
      borderRadius: radius.xs,
    },
    segFirst: {
      borderTopLeftRadius: 6,
      borderBottomLeftRadius: 6,
    },
    segLast: {
      borderTopRightRadius: 6,
      borderBottomRightRadius: 6,
    },
    sectionLabel: {
      marginTop: spacing.lg,
      marginBottom: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 44,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowLast: {
      borderBottomWidth: 0,
    },
    swatch: {
      width: 10,
      height: 18,
      borderRadius: radius.xs,
    },
    rowName: {
      ...textStyles.listItem,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    pct: {
      ...textStyles.numericSmall,
      color: colors.textTertiary,
      minWidth: 34,
      textAlign: 'right',
    },
    amt: {
      ...textStyles.numeric,
      color: colors.textPrimary,
    },
    amtStrong: {
      fontFamily: textStyles.numericLarge.fontFamily,
    },
    stub: {
      marginTop: spacing.md,
      marginHorizontal: -(spacing.md + 4),
      paddingHorizontal: spacing.md + 4,
      paddingVertical: spacing.xs,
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
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 48,
    },
    metaText: {
      flex: 1,
      minWidth: 0,
    },
    metaLabel: {
      ...textStyles.body,
      fontSize: 15,
      color: colors.textPrimary,
    },
    metaSub: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: 2,
    },
    shareButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: 52,
      marginTop: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.brand,
      boxShadow: `0px 3px 0px ${colors.pressEdge}`,
    },
    sharePressed: {
      transform: [{ translateY: 3 }],
      boxShadow: `0px 0px 0px ${colors.pressEdge}`,
    },
    shareBusy: {
      opacity: 0.7,
    },
    shareText: {
      ...textStyles.button,
      fontSize: 17,
      color: colors.onBrand,
    },
  });
