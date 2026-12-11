import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { minTouchTarget, spacing, useTheme } from '../../theme';
import { MAX_STAGGER_ITEMS } from '../motion/tokens';
import { useRevealPercent } from '../motion/useRevealCount';
import { AppText } from '../ui';
import { AnimatedBar } from './AnimatedBar';
import { useChartPalette } from './useChartPalette';

export interface CategoryBarRowProps {
  label: string;
  total: number;
  share: number;
  pctText: string;
  index?: number;
  maxShare?: number;
  color?: string;
  reveal?: boolean;
  onPress?: () => void;
}

const PCT_WIDTH = 44;

export function CategoryBarRow({
  label,
  total,
  share,
  pctText,
  index = 0,
  maxShare = 1,
  color,
  reveal = false,
  onPress,
}: CategoryBarRowProps) {
  const t = useT();
  const colors = useTheme();
  const tone = useChartPalette();
  const amount = formatAmount(total);
  const fraction = maxShare > 0 ? share / maxShare : 0;
  const shownPct = useRevealPercent(pctText, undefined, index < MAX_STAGGER_ITEMS);

  return (
    <>
      <Pressable
        onPress={
          onPress
            ? () => {
                haptics.tap();
                onPress();
              }
            : undefined
        }
        disabled={!onPress}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bgPressed }]}
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={t('reports.categoryA11y', {
          name: label,
          amount,
          percent: pctText.replace('%', ''),
        })}
      >
        <View style={styles.top}>
          <AppText variant="listItem" style={styles.label}>
            {label}
          </AppText>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.amount}>
            {amount}
          </AppText>
          <AppText variant="meta" tone="tertiary" numberOfLines={1} style={styles.pct}>
            {shownPct}
          </AppText>
        </View>
        <AnimatedBar
          fraction={fraction}
          color={color ?? tone(index)}
          delay={Math.min(index, 5) * 30}
        />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouchTarget + spacing.md,
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.stackGap,
    paddingHorizontal: spacing.md,
  },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  label: { flex: 1, minWidth: 0 },
  amount: { textAlign: 'right', fontVariant: ['tabular-nums', 'lining-nums'] },
  pct: { minWidth: PCT_WIDTH, textAlign: 'right' },
});

export { styles as categoryBarRowStyles };
