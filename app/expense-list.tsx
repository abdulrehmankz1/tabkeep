import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { useLanguage, useT } from '../src/i18n';
import { ExpenseListShareControl } from '../src/components/ExpenseListShareCard';
import { Icon } from '../src/components/icons';
import { formatPercent, labelForIso, sharePercents } from '../src/components/reports/format';
import { groupCategoryTotals } from '../src/lib/categories';
import { AnimatedAmount } from '../src/components/reports/AnimatedAmount';
import { AnimatedBar } from '../src/components/reports/AnimatedBar';
import { AmountCell, CategoryChip, DoubleRule, Money, ScreenHeader } from '../src/components/reports/ledger';
import { useCategoryColor } from '../src/components/reports/useCategoryColor';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { isInMonth, monthYearLabel } from '../src/lib/monthFilter';
import { safePush, safeBack } from '../src/lib/navGuard';
import { useCategoryResolver } from '../src/store/useCategoriesStore';
import { confirmMoveToBin, useExpensesStore } from '../src/store/useExpensesStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';

const EASE = Easing.bezier(...motion.easing);

export default function ExpenseList() {
  const { month, category, date } = useLocalSearchParams<{ month?: string; category?: string; date?: string }>();
  const allExpenses = useExpensesStore((s) => s.expenses);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const categoryColor = useCategoryColor();
  const resolveCategory = useCategoryResolver();
  const styles = useMemo(() => createStyles(colors), [colors]);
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

  const sections = useMemo(() => {
    const groups = new Map<string, typeof matched>();
    for (const expense of matched) {
      const list = groups.get(expense.date) ?? [];
      list.push(expense);
      groups.set(expense.date, list);
    }
    return Array.from(groups.values()).map((data) => ({ title: labelForIso(data[0].date, language), data }));
  }, [matched, language]);

  const total = matched.reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const average = matched.length ? Math.round(total / matched.length) : 0;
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
    const month = allExpenses.filter((e) => !e.deletedAt && isInMonth(e.date, monthOffset));
    const groups = groupCategoryTotals(month);
    const index = groups.findIndex((g) => g.name === category);
    if (index < 0) return null;
    return sharePercents(groups.map((g) => g.total))[index];
  }, [allExpenses, category, monthOffset]);
  const share = contextTotal > 0 ? total / contextTotal : 0;
  const sharePct = formatPercent(total, contextTotal, categoryShare ?? Math.round(share * 100));
  const meta = category ? resolveCategory(category) : undefined;
  const title = meta?.label ?? (date ? labelForIso(date, language) : undefined) ?? t('reports.list.title');
  const subtitle = byCategory ? monthYearLabel(monthOffset) : t('reports.list.dailySpending');
  const metaColor = category ? categoryColor(category, meta?.color) : undefined;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader
        title={title}
        subtitle={subtitle}
        onBack={() => safeBack()}
        right={<ExpenseListShareControl expenses={matched} periodLabel={`${title} · ${subtitle}`} />}
        backLabel={t('reports.list.goBack')}
      />

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.summary}>
            <View style={styles.summaryTop}>
              {meta ? (
                <CategoryChip icon={meta.icon} color={metaColor ?? colors.textTertiary} size={40} />
              ) : (
                <View style={styles.summaryIcon}>
                  <Icon name="chart" size={20} color={colors.textPrimary} strokeWidth={1.6} />
                </View>
              )}
              <View style={styles.summaryText}>
                <Text style={styles.label}>{subtitle}</Text>
                <AnimatedAmount value={total} size={26} style={styles.summaryTotal} />
              </View>
            </View>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{matched.length}</Text>
                <Text style={styles.statLabel}>{t('reports.list.expense', { count: matched.length })}</Text>
              </View>
              <View style={[styles.stat, styles.statRuled]}>
                <DoubleRule color={colors.ledgerMargin} />
                <Money value={average} size={15} style={styles.statValue} />
                <Text style={styles.statLabel}>{t('reports.list.average')}</Text>
              </View>
              <View style={[styles.stat, styles.statRuled]}>
                <DoubleRule color={colors.ledgerMargin} />
                <Text style={styles.statValue}>{sharePct}</Text>
                <Text style={styles.statLabel}>{t('reports.list.ofMonth')}</Text>
              </View>
            </View>
            <AnimatedBar fraction={share} color={metaColor ?? colors.textTertiary} />
          </View>
        }
        renderSectionHeader={({ section }) =>
          byCategory ? <Text style={styles.sectionHeader}>{section.title}</Text> : <View style={styles.sectionSpacer} />
        }
        renderItem={({ item, index, section }) => {
          const resolved = resolveCategory(item.category);
          const isFirst = index === 0;
          const isLast = index === section.data.length - 1;
          return (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 45 + 120).duration(420).easing(EASE)}>
              <Pressable
                style={({ pressed }) => [
                  styles.row,
                  isFirst && styles.rowFirst,
                  isLast && styles.rowLast,
                  pressed && styles.rowPressed,
                ]}
                onPress={() => safePush(`/expense/${item.id}`)}
                onLongPress={() => {
                  haptics.warning();
                  confirmMoveToBin(item.id, item.note);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('reports.list.itemA11y', { note: item.note, category: resolved.label, amount: formatAmount(item.amount) })}
                accessibilityHint={t('reports.list.longPressHint')}
              >
                <CategoryChip icon={resolved.icon} color={categoryColor(item.category, item.color)} />
                <View style={styles.rowText}>
                  <Text style={styles.rowNote} numberOfLines={1}>{item.note}</Text>
                  <Text style={styles.rowTime} numberOfLines={1}>
                    {byCategory ? item.time : `${resolved.label} · ${item.time}`}
                  </Text>
                </View>
                <AmountCell>
                  <Money value={item.amount} size={15} style={styles.rowAmount} />
                </AmountCell>
              </Pressable>
            </Animated.View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Icon name="chart" size={28} color={colors.textTertiary} strokeWidth={1.6} />
            <Text style={styles.empty}>{t('reports.list.noneFound')}</Text>
          </View>
        }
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
      paddingBottom: spacing.xl,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    summary: {
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginTop: spacing.xs,
    },
    summaryTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
    },
    summaryIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.chip,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.raised,
    },
    summaryText: {
      flex: 1,
      minWidth: 0,
    },
    summaryTotal: {
      ...textStyles.numericLarge,
      fontSize: 26,
      lineHeight: 30,
      color: colors.textPrimary,
      marginTop: spacing.xs,
    },
    statsRow: {
      flexDirection: 'row',
      paddingVertical: spacing.sm,
      borderTopWidth: borderWidth.hairline,
      borderBottomWidth: borderWidth.hairline,
      borderColor: colors.ruleSoft,
    },
    stat: {
      flex: 1,
      minWidth: 0,
    },
    statRuled: {
      paddingLeft: spacing.sm + borderWidth.margin,
    },
    statValue: {
      ...textStyles.numeric,
      color: colors.textPrimary,
    },
    statLabel: {
      ...textStyles.caption,
      color: colors.textTertiary,
      marginTop: 2,
    },
    sectionHeader: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    sectionSpacer: {
      height: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 60,
      paddingHorizontal: spacing.sm + 4,
      backgroundColor: colors.surface,
      borderLeftWidth: borderWidth.hairline,
      borderRightWidth: borderWidth.hairline,
      borderBottomWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderBottomColor: colors.ruleSoft,
    },
    rowFirst: {
      borderTopWidth: borderWidth.hairline,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
    },
    rowLast: {
      borderBottomColor: colors.rule,
      borderBottomLeftRadius: radius.lg,
      borderBottomRightRadius: radius.lg,
    },
    rowPressed: {
      backgroundColor: colors.raised,
    },
    rowText: {
      flex: 1,
      minWidth: 0,
    },
    rowNote: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    rowTime: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: 2,
    },
    rowAmount: {
      ...textStyles.numeric,
      color: colors.textPrimary,
    },
    emptyWrap: {
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xl,
    },
    empty: {
      ...textStyles.caption,
      color: colors.textTertiary,
      textAlign: 'center',
    },
  });
