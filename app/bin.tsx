import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../src/components/Avatar';
import { Icon } from '../src/components/icons';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { BIN_RETENTION_DAYS, daysLeftInBin } from '../src/lib/bin';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { showActionError } from '../src/lib/saveError';
import { confirmPermanentDelete, useExpensesStore } from '../src/store/useExpensesStore';
import { confirmPermanentDeletePerson, usePeopleStore } from '../src/store/usePeopleStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, fontFamily, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';

export default function Bin() {
  const t = useT();
  useSettingsStore((s) => s.currencyCode);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const allExpenses = useExpensesStore((s) => s.expenses);
  const binnedExpenses = useMemo(() => allExpenses.filter((e) => e.deletedAt), [allExpenses]);
  const restoreExpense = useExpensesStore((s) => s.restoreExpense);
  const purgeExpiredExpenses = useExpensesStore((s) => s.purgeExpiredBinItems);

  const allPeople = usePeopleStore((s) => s.people);
  const binnedPeople = useMemo(() => allPeople.filter((p) => p.deletedAt), [allPeople]);
  const restorePerson = usePeopleStore((s) => s.restorePerson);
  const purgeExpiredPeople = usePeopleStore((s) => s.purgeExpiredBinItems);

  useEffect(() => {
    purgeExpiredExpenses().catch((error) => console.warn('[bin] purge expenses failed', error));
    purgeExpiredPeople().catch((error) => console.warn('[bin] purge people failed', error));
  }, [purgeExpiredExpenses, purgeExpiredPeople]);

  const isEmpty = binnedExpenses.length === 0 && binnedPeople.length === 0;

  async function handleRestoreExpense(id: string) {
    try {
      await restoreExpense(id);
      haptics.success();
    } catch (error) {
      showActionError(t('bin.restoreExpenseFailed'), error);
    }
  }

  async function handleRestorePerson(id: string) {
    try {
      await restorePerson(id);
      haptics.success();
    } catch (error) {
      showActionError(t('bin.restorePersonFailed'), error);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('bin.title')} />

      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.subtitle}>{t('bin.subtitle', { days: BIN_RETENTION_DAYS })}</Text>

        {isEmpty && (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <Icon name="trash" size={24} color={colors.textTertiary} />
            </View>
            <Text style={styles.empty}>{t('bin.empty')}</Text>
          </View>
        )}

        {binnedExpenses.length > 0 && (
          <>
            <Text style={styles.sectionHeader} accessibilityRole="header">
              {t('bin.expenses')}
            </Text>
            <View style={styles.card}>
              {binnedExpenses.map((item, index) => (
                <View key={item.id} style={[styles.row, index < binnedExpenses.length - 1 && styles.ruled]}>
                  <View style={styles.rowMain}>
                    <View style={[styles.chip, { backgroundColor: item.color }]}>
                      <Icon name={item.icon} size={18} color={colors.onCategory} />
                    </View>
                    <View style={styles.rowText}>
                      <Text style={styles.rowNote} numberOfLines={1}>
                        {item.note}
                      </Text>
                      <Text style={styles.rowDays}>{t('bin.daysLeft', { count: daysLeftInBin(item.deletedAt!) })}</Text>
                    </View>
                    <View style={styles.amountCol}>
                      <Text style={styles.rowAmount} numberOfLines={1}>
                        {formatAmount(item.amount)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.actions}>
                    <Pressable
                      style={({ pressed }) => [styles.restoreBtn, pressed && styles.pressed]}
                      onPress={() => handleRestoreExpense(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('bin.restore')}, ${item.note}`}
                    >
                      <Icon name="rotateccw" size={15} color={colors.brand} />
                      <Text style={styles.restoreText}>{t('bin.restore')}</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
                      onPress={() => confirmPermanentDelete(item.id, item.note)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('common.delete')}, ${item.note}`}
                    >
                      <Icon name="trash" size={16} color={colors.moneyOut} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        {binnedPeople.length > 0 && (
          <>
            <Text style={styles.sectionHeader} accessibilityRole="header">
              {t('bin.people')}
            </Text>
            <View style={styles.card}>
              {binnedPeople.map((item, index) => (
                <View key={item.id} style={[styles.row, index < binnedPeople.length - 1 && styles.ruled]}>
                  <View style={styles.rowMain}>
                    <Avatar name={item.name} photo={null} size={36} />
                    <View style={styles.rowText}>
                      <Text style={styles.rowNote} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.rowDays}>{t('bin.daysLeft', { count: daysLeftInBin(item.deletedAt!) })}</Text>
                    </View>
                  </View>
                  <View style={styles.actions}>
                    <Pressable
                      style={({ pressed }) => [styles.restoreBtn, pressed && styles.pressed]}
                      onPress={() => handleRestorePerson(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('bin.restore')}, ${item.name}`}
                    >
                      <Icon name="rotateccw" size={15} color={colors.brand} />
                      <Text style={styles.restoreText}>{t('bin.restore')}</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
                      onPress={() => confirmPermanentDeletePerson(item.id, item.name)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('common.delete')}, ${item.name}`}
                    >
                      <Icon name="trash" size={16} color={colors.moneyOut} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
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
    subtitle: {
      ...textStyles.caption,
      fontSize: 14,
      lineHeight: 19,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
    list: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xl,
    },
    sectionHeader: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      paddingHorizontal: spacing.md - spacing.xs,
    },
    row: {
      paddingVertical: spacing.md - spacing.xs,
      gap: spacing.sm,
    },
    ruled: {
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowMain: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md - spacing.xs,
    },
    chip: {
      width: 36,
      height: 36,
      borderRadius: radius.chip,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    rowNote: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    rowDays: {
      ...textStyles.meta,
      color: colors.foil,
    },
    amountCol: {
      alignSelf: 'stretch',
      justifyContent: 'center',
      paddingLeft: spacing.sm,
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
      minWidth: 84,
      alignItems: 'flex-end',
    },
    rowAmount: {
      ...textStyles.numeric,
      color: colors.textSecondary,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      justifyContent: 'flex-end',
    },
    restoreBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.paper,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    deleteBtn: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.moneyOutSoft,
    },
    pressed: {
      transform: [{ translateY: 2 }],
      boxShadow: 'none',
    },
    restoreText: {
      color: colors.brand,
      fontSize: 14.5,
      fontFamily: fontFamily.bodySemiBold,
    },
    emptyWrap: {
      alignItems: 'center',
      gap: spacing.md - spacing.xs,
      marginTop: spacing.xxl,
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: radius.full,
      borderWidth: borderWidth.strong,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    empty: {
      ...textStyles.body,
      fontSize: 15,
      color: colors.textTertiary,
    },
  });
