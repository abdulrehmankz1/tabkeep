import { StyleSheet, View } from 'react-native';
import { borderWidth, controlHeight, minTouchTarget, radius, spacing, useTheme } from '../../theme';
import { incomeRowStyles } from '../income/IncomeRow';
import { ICON_TILE } from '../ui/Row';
import { COMPACT_SUMMARY, summaryCardStyles } from '../ui/SummaryCard';
import { Bone, Skeleton, TextBone } from './Skeleton';

const LIST_GROUPS = [3, 2];
const DETAIL_ROWS = 5;

function CompactSummaryBones({ stats, testID }: { stats: number; testID: string }) {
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
      {stats > 0 && (
        <>
          <View
            style={[summaryCardStyles.compactDivider, { backgroundColor: colors.borderSoft }]}
          />
          <View style={summaryCardStyles.compactStats}>
            {Array.from({ length: stats }).map((_, i) => (
              <View
                key={i}
                style={[summaryCardStyles.compactStat, i > 0 && summaryCardStyles.compactStatEnd]}
              >
                <TextBone variant="meta" width={40} />
                <TextBone variant="numericSmall" width={48} />
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

export function IncomeListSkeleton() {
  const colors = useTheme();
  return (
    <Skeleton testID="skeleton-income-list" style={styles.screen}>
      <Bone
        testID="skeleton-income-month"
        width={200}
        height={minTouchTarget}
        radius={radius.pill}
        style={styles.month}
      />
      <CompactSummaryBones stats={3} testID="skeleton-income-summary" />
      {LIST_GROUPS.map((rows, g) => (
        <View key={g} testID="skeleton-income-group">
          <View style={styles.groupHead}>
            <TextBone variant="subtitle" width={96} />
            <TextBone variant="numericSmall" width={72} />
          </View>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
            ]}
          >
            {Array.from({ length: rows }).map((_, i) => (
              <View key={i} testID="skeleton-income-row">
                {i > 0 && <View style={[styles.rule, { backgroundColor: colors.borderSoft }]} />}
                <View style={[incomeRowStyles.row, styles.rowPad]}>
                  <Bone width={ICON_TILE} height={ICON_TILE} radius={radius.tile} />
                  <View style={incomeRowStyles.body}>
                    <TextBone variant="listItem" width={i % 2 ? '45%' : '60%'} />
                    <TextBone variant="meta" width="40%" />
                  </View>
                  <TextBone variant="numeric" width={72} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Skeleton>
  );
}

export function IncomeDetailSkeleton() {
  const colors = useTheme();
  return (
    <Skeleton testID="skeleton-income-detail" style={[styles.screen, styles.detail]}>
      <CompactSummaryBones stats={0} testID="skeleton-income-detail-summary" />
      <View
        testID="skeleton-income-detail-rows"
        style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft }]}
      >
        {Array.from({ length: DETAIL_ROWS }).map((_, i) => (
          <View key={i}>
            {i > 0 && <View style={[styles.rule, { backgroundColor: colors.borderSoft }]} />}
            <View style={[styles.detailRow, styles.rowPad]}>
              <TextBone variant="listItem" width="30%" />
              <TextBone variant="caption" width="35%" />
            </View>
          </View>
        ))}
      </View>
      <Bone width="100%" height={controlHeight.button} radius={radius.pill} />
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
  detail: { gap: spacing.md },
  month: { alignSelf: 'center', marginBottom: spacing.stackGap },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  card: { borderRadius: radius.card, borderWidth: borderWidth.hairline, overflow: 'hidden' },
  rule: { height: borderWidth.hairline },
  rowPad: { paddingHorizontal: spacing.md },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: controlHeight.row,
  },
});
