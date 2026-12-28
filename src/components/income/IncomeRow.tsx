import { Pressable, StyleSheet, Text, View } from 'react-native';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { controlHeight, maxFontScale, spacing, textStyles, useTheme } from '../../theme';
import type { IconName } from '../icons';
import { useCardGutter } from '../ui/Card';
import { IconTile } from '../ui/Row';

export interface IncomeRowProps {
  note?: string;
  category: string;
  icon: IconName;
  iconColor?: string;
  accountName?: string;
  time?: string;
  amount: number;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}

export function incomeRowMeta(category: string, accountName?: string, time?: string): string {
  return [category, accountName, time].filter(Boolean).join(' · ');
}

export function IncomeRow({
  note,
  category,
  icon,
  iconColor,
  accountName,
  time,
  amount,
  onPress,
  onLongPress,
  testID,
}: IncomeRowProps) {
  const colors = useTheme();
  const gutter = useCardGutter();
  const title = note?.trim() ? note.trim() : category;
  const meta = incomeRowMeta(category, accountName, time);
  const value = `+ ${formatAmount(Math.abs(amount))}`;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={
        onLongPress
          ? () => {
              haptics.select();
              onLongPress();
            }
          : undefined
      }
      disabled={!onPress && !onLongPress}
      testID={testID}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${title}, ${meta}, ${value}`}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: gutter },
        pressed && { backgroundColor: colors.bgPressed },
      ]}
    >
      <IconTile icon={icon} color={iconColor} />
      <View style={styles.body}>
        <Text
          style={[styles.title, { color: colors.textPrimary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.listItem}
        >
          {title}
        </Text>
        <Text
          style={[styles.meta, { color: colors.textTertiary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.meta}
        >
          {meta}
        </Text>
      </View>
      <Text
        style={[styles.amount, { color: colors.moneyIn }]}
        numberOfLines={1}
        maxFontSizeMultiplier={maxFontScale.numeric}
      >
        {value}
      </Text>
    </Pressable>
  );
}

export const incomeRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: controlHeight.rowWithMeta,
    paddingVertical: spacing.sm,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...textStyles.listItem },
  meta: { ...textStyles.meta },
  amount: { ...textStyles.numeric, flexShrink: 0, maxWidth: '45%', textAlign: 'right' },
});

const styles = incomeRowStyles;
