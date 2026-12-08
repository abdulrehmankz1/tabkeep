import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useDerivedValue, useReducedMotion, withTiming } from 'react-native-reanimated';
import { useLanguage, useT } from '../src/i18n';
import { dayLabelForIso } from '../src/lib/dateGroup';
import { ExpenseListShareControl } from '../src/components/ExpenseListShareCard';
import { Icon } from '../src/components/icons';
import { AmountCell, CategoryChip, Money, MonthStepper, ScreenHeader } from '../src/components/reports/ledger';
import { useCategoryColor } from '../src/components/reports/useCategoryColor';
import { listCategoryNames } from '../src/lib/categories';
import { formatAmount } from '../src/lib/money';
import { isInMonth, monthYearLabel } from '../src/lib/monthFilter';
import { safePush, safeBack } from '../src/lib/navGuard';
import { useCategoryResolver, useCustomCategories } from '../src/store/useCategoriesStore';
import { confirmMoveToBin, useExpensesStore } from '../src/store/useExpensesStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';

export default function History() {
  const allExpenses = useExpensesStore((s) => s.expenses);
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const resolveCategory = useCategoryResolver();
  const categoryColor = useCategoryColor();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [monthOffset, setMonthOffset] = useState(0);
  const [activeCategory, setActiveCategory] = useState('All');
  const [categoryListOpen, setCategoryListOpen] = useState(false);
  const customCategories = useCustomCategories();
  const categoryNames = useMemo(
    () => [
      'All',
      ...listCategoryNames(
        customCategories,
        allExpenses.filter((e) => !e.deletedAt).map((e) => e.category),
      ),
    ],
    [customCategories, allExpenses],
  );

  const sections = useMemo(() => {
    const expenses = allExpenses.filter((e) => !e.deletedAt && isInMonth(e.date, monthOffset));
    const filtered =
      activeCategory === 'All'
        ? expenses
        : expenses.filter((e) => e.category === activeCategory);
    const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));

    const groups = new Map<string, typeof expenses>();
    for (const expense of sorted) {
      const list = groups.get(expense.date) ?? [];
      list.push(expense);
      groups.set(expense.date, list);
    }
    return Array.from(groups.values()).map((data) => ({ title: dayLabelForIso(data[0].date, language), data }));
  }, [activeCategory, allExpenses, monthOffset, language]);

  const shareExpenses = useMemo(() => sections.flatMap((s) => s.data), [sections]);
  const chevronTurn = useDerivedValue(() => {
    const target = categoryListOpen ? 180 : 0;
    return reduceMotion ? target : withTiming(target, { duration: 250 });
  });
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevronTurn.value}deg` }] }));
  const activeLabel = activeCategory === 'All' ? t('reports.history.allCategories') : resolveCategory(activeCategory).label;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader
        title={monthYearLabel(monthOffset)}
        onBack={() => safeBack()}
        backLabel={t('reports.list.goBack')}
        right={
          <View style={styles.headerRight}>
          <MonthStepper
            canNext={monthOffset > 0}
            onPrev={() => setMonthOffset((o) => o + 1)}
            onNext={() => setMonthOffset((o) => Math.max(0, o - 1))}
            prevLabel={t('reports.prevMonth')}
            nextLabel={t('reports.nextMonth')}
          />
          <ExpenseListShareControl expenses={shareExpenses} periodLabel={monthYearLabel(monthOffset)} />
          </View>
        }
      />

      <View style={styles.filterAnchor}>
        <View style={styles.filterRow}>
          <Text style={styles.filterLabel}>{t('reports.history.filterBy')}</Text>
          <Pressable
            style={({ pressed }) => [styles.filterDropdown, pressed && styles.pressed]}
            onPress={() => setCategoryListOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel={`${t('reports.history.filterBy')}, ${activeLabel}`}
            accessibilityState={{ expanded: categoryListOpen }}
          >
            <Text style={styles.filterDropdownText} numberOfLines={1}>{activeLabel}</Text>
            <Animated.View style={chevronStyle}>
              <Icon name="chevrondown" size={16} color={colors.textTertiary} strokeWidth={1.6} />
            </Animated.View>
          </Pressable>
        </View>

        {categoryListOpen && (
          <Animated.View
            entering={FadeIn.duration(motion.press * 2)}
            exiting={FadeOut.duration(motion.press * 2)}
            style={styles.categoryList}
          >
            {categoryNames.map((name, index) => {
              const selected = activeCategory === name;
              const label = name === 'All' ? t('reports.history.allCategories') : resolveCategory(name).label;
              return (
                <Pressable
                  key={name}
                  style={({ pressed }) => [styles.categoryListItem, index === 0 && styles.categoryListFirst, pressed && styles.pressed]}
                  onPress={() => {
                    setActiveCategory(name);
                    setCategoryListOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.categoryListText, selected && styles.categoryListTextOn]} numberOfLines={1}>{label}</Text>
                  {selected && <Icon name="check" size={16} color={colors.brand} strokeWidth={1.6} />}
                </Pressable>
              );
            })}
          </Animated.View>
        )}
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionHeader} accessibilityRole="header">{section.title}</Text>
        )}
        renderItem={({ item, index, section }) => {
          const resolved = resolveCategory(item.category);
          return (
            <Pressable
              style={({ pressed }) => [
                styles.row,
                index === 0 && styles.rowFirst,
                index === section.data.length - 1 && styles.rowLast,
                pressed && styles.pressed,
              ]}
              onPress={() => safePush(`/expense/${item.id}`)}
              onLongPress={() => confirmMoveToBin(item.id, item.note)}
              accessibilityRole="button"
              accessibilityLabel={t('reports.list.itemA11y', { note: item.note, category: resolved.label, amount: formatAmount(item.amount) })}
              accessibilityHint={t('reports.list.longPressHint')}
            >
              <CategoryChip icon={resolved.icon} color={categoryColor(item.category, item.color)} />
              <View style={styles.rowText}>
                <Text style={styles.rowNote} numberOfLines={1}>{item.note}</Text>
                <Text style={styles.rowTime} numberOfLines={1}>{item.time}</Text>
              </View>
              <AmountCell>
                <Money value={item.amount} size={15} style={styles.rowAmount} />
              </AmountCell>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>{t('reports.history.noneInCategory')}</Text>}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    headerRight: { flexDirection: 'row', alignItems: 'center' },
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    filterAnchor: {
      position: 'relative',
      zIndex: 10,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.sm,
    },
    filterLabel: {
      ...textStyles.label,
      color: colors.textTertiary,
      flexShrink: 1,
    },
    filterDropdown: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 44,
      maxWidth: 200,
      paddingHorizontal: spacing.sm + 4,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
    },
    filterDropdownText: {
      ...textStyles.listItem,
      fontSize: 14.5,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    categoryList: {
      position: 'absolute',
      top: '100%',
      right: spacing.md,
      width: 200,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      overflow: 'hidden',
      boxShadow: `0px 10px 28px -14px ${colors.shadow}`,
      elevation: 12,
    },
    categoryListItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      paddingHorizontal: spacing.sm + 4,
      borderTopWidth: borderWidth.hairline,
      borderTopColor: colors.ruleSoft,
    },
    categoryListFirst: {
      borderTopWidth: 0,
    },
    categoryListText: {
      ...textStyles.body,
      fontSize: 15.5,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    categoryListTextOn: {
      fontFamily: textStyles.bodyStrong.fontFamily,
      color: colors.brand,
    },
    list: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.lg,
    },
    sectionHeader: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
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
    pressed: {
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
    empty: {
      ...textStyles.caption,
      color: colors.textTertiary,
      textAlign: 'center',
      marginTop: spacing.xl,
    },
  });
