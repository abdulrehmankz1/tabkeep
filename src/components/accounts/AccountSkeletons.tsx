import { StyleSheet, View } from 'react-native';
import { radius, spacing, useTheme } from '../../theme';
import { Bone, Skeleton, TextBone } from '../skeleton/Skeleton';
import { Card } from '../ui/Card';
import { ICON_TILE } from '../ui/Row';
import { COMPACT_SUMMARY, summaryCardStyles } from '../ui/SummaryCard';
import { accountActivityStyles } from './AccountActivityList';
import { accountRowStyles } from './AccountRow';

export const ACCOUNT_PILL_HEIGHT = 56;
const LIST_ROWS = 3;
const DETAIL_ROWS = 4;

function SummaryBones({ stats, testID }: { stats: number; testID: string }) {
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
        <Bone width={112} height={COMPACT_SUMMARY.amountLineHeight} radius={radius.sm} />
      </View>
      <View style={[summaryCardStyles.compactDivider, { backgroundColor: colors.borderSoft }]} />
      <View style={summaryCardStyles.compactStats}>
        {Array.from({ length: stats }).map((_, i) => (
          <View
            key={i}
            style={[summaryCardStyles.compactStat, i > 0 && summaryCardStyles.compactStatEnd]}
          >
            <TextBone variant="meta" width={stats > 1 ? 48 : 128} />
            <TextBone variant="numericSmall" width={72} />
          </View>
        ))}
      </View>
    </View>
  );
}

function PillPair({ testID }: { testID: string }) {
  return (
    <View testID={testID} style={styles.pair}>
      <Bone width={0} height={ACCOUNT_PILL_HEIGHT} radius={radius.pill} style={styles.flex} />
      <Bone width={0} height={ACCOUNT_PILL_HEIGHT} radius={radius.pill} style={styles.flex} />
    </View>
  );
}

function RowBones({ count, testID }: { count: number; testID: string }) {
  return (
    <Card>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          testID={testID}
          style={[accountRowStyles.row, { paddingHorizontal: spacing.md }]}
        >
          <Bone width={ICON_TILE} height={ICON_TILE} radius={radius.tile} />
          <View style={accountRowStyles.body}>
            <TextBone variant="listItem" width={i % 2 ? '45%' : '60%'} />
            <TextBone variant="meta" width="30%" />
          </View>
          <TextBone variant="numeric" width={80} />
        </View>
      ))}
    </Card>
  );
}

export function AccountsSkeleton() {
  return (
    <Skeleton testID="skeleton-accounts" style={styles.screen}>
      <SummaryBones stats={1} testID="skeleton-accounts-summary" />
      <PillPair testID="skeleton-accounts-actions" />
      <View style={styles.sectionHead}>
        <TextBone variant="subtitle" width={120} />
      </View>
      <RowBones count={LIST_ROWS} testID="skeleton-accounts-row" />
    </Skeleton>
  );
}

export function AccountDetailSkeleton() {
  return (
    <Skeleton testID="skeleton-account" style={styles.screen}>
      <SummaryBones stats={2} testID="skeleton-account-summary" />
      <PillPair testID="skeleton-account-actions" />
      <View style={styles.sectionHead}>
        <TextBone variant="subtitle" width={88} />
      </View>
      <View style={[accountActivityStyles.dayHead, styles.dayHead]}>
        <TextBone variant="label" width={72} />
        <TextBone variant="numericSmall" width={64} />
      </View>
      <RowBones count={DETAIL_ROWS} testID="skeleton-account-row" />
    </Skeleton>
  );
}

export const accountScreenStyles = StyleSheet.create({
  screen: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm + 2, marginTop: spacing.stackGap },
  flex: { flex: 1 },
  sectionHead: { marginTop: spacing.lg, marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between' },
});

const styles = accountScreenStyles;
