import { StyleSheet, View } from 'react-native';
import { radius, spacing, useTheme } from '../../theme';
import { GUTTER, peopleKitStyles, SurfaceCard } from '../people/kit';
import { personTimelineStyles } from '../people/PersonTimeline';
import { Bone, Skeleton, TextBone } from '../skeleton/Skeleton';
import { ICON_TILE } from '../ui/Row';
import { COMPACT_SUMMARY, summaryCardStyles } from '../ui/SummaryCard';
import { goalCardStyles } from './GoalCard';
import { GOAL_BAR_HEIGHT } from './GoalProgressBar';

const LIST_CARDS = 3;
const DETAIL_ROWS = 3;

function SummaryBones({ testID, stats }: { testID: string; stats: boolean }) {
  const colors = useTheme();
  return (
    <View
      testID={testID}
      style={[
        summaryCardStyles.card,
        summaryCardStyles.compactCard,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
      ]}
    >
      <View style={summaryCardStyles.compactTop}>
        <Bone circle={COMPACT_SUMMARY.badge} />
        <View style={summaryCardStyles.compactText}>
          <TextBone variant="bodyStrong" width="70%" />
          <TextBone variant="meta" width="45%" />
        </View>
        <Bone width={104} height={COMPACT_SUMMARY.amountLineHeight} radius={radius.sm} />
      </View>
      {stats ? (
        <>
          <View
            style={[summaryCardStyles.compactDivider, { backgroundColor: colors.borderSoft }]}
          />
          <View style={summaryCardStyles.compactStats}>
            {[0, 1].map((i) => (
              <View
                key={i}
                style={[summaryCardStyles.compactStat, i > 0 && summaryCardStyles.compactStatEnd]}
              >
                <TextBone variant="meta" width={40} />
                <TextBone variant="numericSmall" width={64} />
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

export function GoalsSkeleton() {
  const colors = useTheme();
  return (
    <Skeleton testID="skeleton-goals" style={styles.pad}>
      <SummaryBones testID="skeleton-goals-summary" stats />
      <Bone width="100%" height={GOAL_BAR_HEIGHT} radius={radius.pill} style={styles.summaryBar} />
      <View style={styles.list}>
        {Array.from({ length: LIST_CARDS }).map((_, i) => (
          <View
            key={i}
            testID="skeleton-goals-card"
            style={[
              goalCardStyles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
            ]}
          >
            <View style={goalCardStyles.top}>
              <Bone width={ICON_TILE} height={ICON_TILE} radius={radius.tile} />
              <View style={goalCardStyles.body}>
                <TextBone variant="bodyStrong" width={i % 2 ? '45%' : '60%'} />
                <TextBone variant="meta" width="50%" />
              </View>
              <TextBone variant="numeric" width={40} />
            </View>
            <Bone
              width="100%"
              height={GOAL_BAR_HEIGHT}
              radius={radius.pill}
              style={goalCardStyles.bar}
            />
            <TextBone variant="meta" width="55%" />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

export function GoalDetailSkeleton() {
  const colors = useTheme();
  return (
    <Skeleton testID="skeleton-goal" style={styles.pad}>
      <SummaryBones testID="skeleton-goal-summary" stats />
      <Bone width="100%" height={GOAL_BAR_HEIGHT} radius={radius.pill} style={styles.summaryBar} />
      <View testID="skeleton-goal-actions" style={[styles.pair, styles.pairTop]}>
        <Bone width={0} height={56} radius={radius.pill} style={styles.flex} />
        <Bone width={0} height={56} radius={radius.pill} style={styles.flex} />
      </View>
      <View style={peopleKitStyles.sectionHead}>
        <TextBone variant="subtitle" width={96} />
      </View>
      <View style={personTimelineStyles.section}>
        <View style={[personTimelineStyles.groupHead, personTimelineStyles.groupMonth]}>
          <View style={personTimelineStyles.groupLabel}>
            <TextBone variant="label" width={80} />
          </View>
          <TextBone variant="numericSmall" width={56} />
        </View>
        <SurfaceCard>
          {Array.from({ length: DETAIL_ROWS }).map((_, i) => (
            <View key={i} testID="skeleton-goal-row">
              {i > 0 && (
                <View
                  style={[personTimelineStyles.divider, { backgroundColor: colors.borderSoft }]}
                />
              )}
              <View style={personTimelineStyles.row}>
                <Bone width={ICON_TILE} height={ICON_TILE} radius={radius.tile} />
                <View style={personTimelineStyles.main}>
                  <TextBone variant="bodyStrong" width={i % 2 ? '40%' : '55%'} />
                  <TextBone variant="meta" width="30%" />
                </View>
                <TextBone variant="numeric" width={72} />
              </View>
            </View>
          ))}
        </SurfaceCard>
      </View>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { paddingHorizontal: GUTTER, paddingTop: spacing.sm },
  summaryBar: { marginTop: spacing.sm },
  list: { marginTop: spacing.md, gap: spacing.stackGap },
  pair: { flexDirection: 'row', gap: spacing.sm + 2 },
  pairTop: { marginTop: spacing.stackGap },
});
