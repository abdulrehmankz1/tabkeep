import { StyleSheet, View } from 'react-native';
import { COMPACT_SUMMARY, SummaryCard, type SummaryCardProps } from '../ui/SummaryCard';
import { GOAL_BAR_HEIGHT, GoalProgressBar } from './GoalProgressBar';

export const GOAL_SUMMARY_BAR = {
  inset: COMPACT_SUMMARY.paddingHorizontal,
  bottom: COMPACT_SUMMARY.paddingVertical,
  gap: COMPACT_SUMMARY.gap,
};

export interface GoalSummaryCardProps extends Omit<SummaryCardProps, 'layout' | 'children'> {
  fraction: number;
  barColor: string;
  barTestID?: string;
}

export function GoalSummaryCard({
  fraction,
  barColor,
  barTestID,
  style,
  ...card
}: GoalSummaryCardProps) {
  return (
    <View>
      <SummaryCard {...card} layout="compact" style={[styles.card, style]} />
      <GoalProgressBar
        fraction={fraction}
        color={barColor}
        style={styles.bar}
        testID={barTestID}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingBottom: GOAL_SUMMARY_BAR.bottom + GOAL_BAR_HEIGHT + GOAL_SUMMARY_BAR.gap },
  bar: {
    position: 'absolute',
    left: GOAL_SUMMARY_BAR.inset,
    right: GOAL_SUMMARY_BAR.inset,
    bottom: GOAL_SUMMARY_BAR.bottom,
  },
});
