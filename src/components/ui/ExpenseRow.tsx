import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { controlHeight, maxFontScale, spacing, textStyles, useTheme } from '../../theme';
import type { IconName } from '../icons';
import { Hairline, useCardGutter, useInCard } from './Card';
import { IconTile } from './Row';

export interface ExpenseRowProps {
  note?: string;
  category: string;
  icon?: IconName;
  time?: string;
  amount: number;
  source?: 'manual' | 'ocr';
  last?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function expenseMeta(
  category: string,
  time: string | undefined,
  scannedLabel: string | null,
): string {
  return [category, time, scannedLabel].filter(Boolean).join(' · ');
}

export function ExpenseRow({
  note,
  category,
  icon = 'tag',
  time,
  amount,
  source,
  last,
  onPress,
  onLongPress,
  style,
  testID,
}: ExpenseRowProps) {
  const t = useT();
  const colors = useTheme();
  const inCard = useInCard();
  const gutter = useCardGutter();
  const title = note?.trim() ? note.trim() : category;
  const meta = expenseMeta(category, time, source === 'ocr' ? t('common.expense.scanned') : null);
  const value = formatAmount(amount);

  return (
    <View style={style}>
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
        <IconTile icon={icon} />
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
          style={[styles.amount, { color: colors.textPrimary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.numeric}
        >
          {value}
        </Text>
      </Pressable>
      {!inCard && !last && <Hairline />}
    </View>
  );
}

const styles = StyleSheet.create({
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
