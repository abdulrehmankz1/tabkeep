import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../icons';
import { borderWidth, fontSize, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { AMOUNT_COLUMN } from './CategoryLedger';
import { MoneyText } from './MoneyText';

interface RecentRowProps {
  note: string;
  time: string;
  amount: number;
  icon: IconName;
  color: string;
  dayLabel: string | null;
  first: boolean;
  last: boolean;
  lastOfDay: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

export function RecentRow({
  note,
  time,
  amount,
  icon,
  color,
  dayLabel,
  first,
  last,
  lastOfDay,
  onPress,
  onLongPress,
}: RecentRowProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.card, first && styles.cardFirst, last && styles.cardLast]}>
      {dayLabel ? (
        <View style={[styles.dayHead, !first && styles.dayHeadSpaced]} accessibilityRole="header">
          <Text style={styles.dayText}>{dayLabel}</Text>
        </View>
      ) : null}
      <Pressable
        style={({ pressed }) => [styles.row, (last || lastOfDay) && styles.rowLast, pressed && styles.rowPressed]}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="button"
      >
        <View style={[styles.chip, { backgroundColor: color }]}>
          <Icon name={icon} size={18} color={colors.onCategory} strokeWidth={1.6} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.note} numberOfLines={1}>
            {note}
          </Text>
          <Text style={styles.time}>{time}</Text>
        </View>
        <View style={styles.amountCol}>
          <MoneyText paisas={amount} style={styles.amount} prefixSize={fontSize.label - 1} />
        </View>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderLeftWidth: borderWidth.hairline,
      borderRightWidth: borderWidth.hairline,
      borderColor: colors.rule,
      paddingHorizontal: spacing.sm + spacing.xs,
    },
    cardFirst: {
      borderTopWidth: borderWidth.hairline,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingTop: spacing.xs,
    },
    cardLast: {
      borderBottomWidth: borderWidth.hairline,
      borderBottomLeftRadius: radius.lg,
      borderBottomRightRadius: radius.lg,
      paddingBottom: spacing.xs,
    },
    dayHead: {
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
    },
    dayHeadSpaced: {
      paddingTop: spacing.md,
    },
    dayText: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + spacing.xs,
      minHeight: 60,
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowLast: {
      borderBottomWidth: 0,
    },
    rowPressed: {
      backgroundColor: colors.raised,
      borderRadius: radius.md,
    },
    chip: {
      width: 36,
      height: 36,
      borderRadius: radius.chip,
      alignItems: 'center',
      justifyContent: 'center',
    },
    grow: {
      flex: 1,
      minWidth: 0,
    },
    note: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    time: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: 2,
    },
    amountCol: {
      width: AMOUNT_COLUMN,
      alignSelf: 'stretch',
      justifyContent: 'center',
      paddingLeft: spacing.sm,
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
    },
    amount: {
      ...textStyles.numeric,
      color: colors.moneyOut,
      textAlign: 'right',
    },
  });
