import { StyleSheet, Text, View } from 'react-native';
import { useLanguage, useT } from '../../i18n';
import { themedAccountColor } from '../../lib/accountMeta';
import { formatDisplayDate } from '../../lib/dateGroup';
import type { GoalListRow } from '../../lib/goalMeta';
import { goalIconOrDefault } from '../../lib/goalMeta';
import { formatPercent } from '../../lib/goalProgress';
import { formatAmount } from '../../lib/money';
import {
  borderWidth,
  maxFontScale,
  radius,
  spacing,
  tabularNums,
  textStyles,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import { Icon } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { PRESS_SCALE_ROW } from '../motion/tokens';
import { ICON_TILE, IconTile } from '../ui/Row';
import { GoalProgressBar } from './GoalProgressBar';

export function useGoalColor(color: string): string {
  const light = useResolvedTheme() === 'light';
  return themedAccountColor(color, light);
}

export function GoalCard({ row, onPress }: { row: GoalListRow; onPress: () => void }) {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const { goal, progress } = row;
  const tint = useGoalColor(goal.color);
  const saved = formatAmount(progress.saved);
  const target = formatAmount(goal.targetAmount);
  const percent = formatPercent(progress.percent);
  const status = progress.isReached
    ? t('goals.card.reached')
    : t('goals.card.left', { amount: formatAmount(progress.remaining) });
  const plan = progress.overdue
    ? t('goals.card.overdue')
    : progress.monthlyNeeded && goal.targetDate !== undefined
      ? t('goals.card.monthly', {
          amount: formatAmount(progress.monthlyNeeded),
          date: formatDisplayDate(new Date(goal.targetDate), language),
        })
      : undefined;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={PRESS_SCALE_ROW}
      testID={`goal-card-${goal.id}`}
      accessibilityRole="button"
      accessibilityLabel={[
        t('goals.card.a11y', { name: goal.name, saved, target, percent }),
        status,
        plan,
      ]
        .filter(Boolean)
        .join('. ')}
      style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft }]}
    >
      <View style={styles.top}>
        <IconTile icon={goalIconOrDefault(goal.icon)} color={tint} />
        <View style={styles.body}>
          <Text
            style={[textStyles.bodyStrong, { color: colors.textPrimary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.bodyStrong}
          >
            {goal.name}
          </Text>
          <Text
            style={[textStyles.meta, tabularNums, { color: colors.textSecondary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.meta}
          >
            {t('goals.card.of', { saved, target })}
          </Text>
        </View>
        {progress.isReached ? (
          <View style={[styles.check, { backgroundColor: colors.accent }]}>
            <Icon name="check" size={16} color={colors.onAccent} strokeWidth={2.4} />
          </View>
        ) : (
          <Text
            style={[textStyles.numeric, { color: colors.textPrimary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.numeric}
          >
            {percent}
          </Text>
        )}
      </View>
      <GoalProgressBar fraction={progress.fraction} color={tint} style={styles.bar} />
      <Text
        style={[textStyles.meta, { color: colors.textTertiary }]}
        numberOfLines={2}
        maxFontSizeMultiplier={maxFontScale.meta}
      >
        {[status, plan].filter(Boolean).join(' · ')}
      </Text>
    </PressableScale>
  );
}

export function DoneGoalRow({
  row,
  first,
  onPress,
}: {
  row: GoalListRow;
  first: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const { goal, progress } = row;
  const tint = useGoalColor(goal.color);
  const meta =
    goal.status === 'completed'
      ? t('goals.card.bought', {
          date: formatDisplayDate(new Date(goal.completedAt ?? goal.createdAt), language),
        })
      : t('goals.status.archived');
  const amount = formatAmount(progress.saved);
  return (
    <View>
      {!first && <View style={[styles.divider, { backgroundColor: colors.borderSoft }]} />}
      <PressableScale
        onPress={onPress}
        scaleTo={1}
        underlayColor={colors.bgPressed}
        testID={`goal-done-${goal.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${goal.name}, ${meta}, ${amount}`}
        style={styles.doneRow}
      >
        <IconTile icon={goalIconOrDefault(goal.icon)} color={tint} />
        <View style={styles.body}>
          <Text
            style={[textStyles.bodyStrong, { color: colors.textPrimary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.bodyStrong}
          >
            {goal.name}
          </Text>
          <Text
            style={[textStyles.meta, { color: colors.textTertiary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.meta}
          >
            {meta}
          </Text>
        </View>
        <Text
          style={[textStyles.numeric, { color: colors.textSecondary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.numeric}
        >
          {amount}
        </Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.stackGap,
    gap: spacing.sm,
    minHeight: 112,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.stackGap },
  body: { flex: 1, minWidth: 0, gap: 2 },
  bar: { marginTop: spacing.xs },
  check: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: borderWidth.hairline,
    marginLeft: spacing.md + ICON_TILE + spacing.stackGap,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 64,
  },
});

export { styles as goalCardStyles };
