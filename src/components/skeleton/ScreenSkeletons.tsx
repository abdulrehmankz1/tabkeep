import { Fragment, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { borderWidth, controlHeight, minTouchTarget, radius, spacing, useTheme } from '../../theme';
import { useCardSurface } from '../charts/surface';
import { labRibbonStyles, RIBBON_HEIGHT } from '../charts/lab/LabRibbon';
import { homeSectionHeadStyles } from '../home/SectionHead';
import { recentDaysStyles } from '../home/RecentDays';
import { spendHeroStyles } from '../home/SpendHero';
import { GUTTER, peopleKitStyles, RowDivider, SurfaceCard } from '../people/kit';
import { PEOPLE_AVATAR, peopleListRowStyles } from '../people/PeopleListRow';
import { personTimelineStyles } from '../people/PersonTimeline';
import { categoryBarRowStyles } from '../reports/CategoryBarRow';
import { CASHFLOW_BAR_HEIGHT } from '../reports/IncomeVsSpentCard';
import { DAILY_CHART_HEIGHT } from '../reports/DailyStrip';
import { reportsSectionHeadStyles } from '../reports/SectionHead';
import { Card } from '../ui/Card';
import { ICON_TILE } from '../ui/Row';
import { COMPACT_SUMMARY, SUMMARY_ACTION_ICON, summaryCardStyles } from '../ui/SummaryCard';
import { Bone, Skeleton, TextBone } from './Skeleton';

const HOME_RECENT = [3, 2];
const PEOPLE_SECTIONS = [3, 2];
const PERSON_ROWS = 4;
const REPORT_BARS = Array.from({ length: 30 }, (_, i) => 0.15 + ((i * 37) % 70) / 100);
const REPORT_ROWS = [0.9, 0.6, 0.45, 0.3];

function PillShell({ children }: { children: ReactNode }) {
  const colors = useTheme();
  return (
    <View
      style={[
        peopleKitStyles.pill,
        peopleKitStyles.pillSmall,
        peopleKitStyles.flex,
        {
          minHeight: minTouchTarget,
          backgroundColor: colors.bgSurface,
          borderWidth: borderWidth.strong,
          borderColor: colors.border,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function HomeSkeleton() {
  const surface = useCardSurface();
  return (
    <Skeleton testID="skeleton-home" style={styles.home}>
      <Card divided={false} style={[labRibbonStyles.card, surface]}>
        <View testID="skeleton-home-hero" style={spendHeroStyles.wrap}>
          <View style={spendHeroStyles.head}>
            <TextBone variant="label" width={150} />
            <Bone circle={20} />
          </View>
          <TextBone variant="heroAmount" width={190} />
        </View>
        <Bone testID="skeleton-home-ribbon" width="100%" height={RIBBON_HEIGHT - spacing.sm} radius={radius.lg} style={styles.ribbon} />
        <View style={labRibbonStyles.chipsContent}>
          {[96, 80, 72].map((w) => (
            <Bone key={w} width={w} height={controlHeight.chip} radius={radius.md} />
          ))}
        </View>
        <View style={labRibbonStyles.footer}>
          <TextBone variant="meta" width={72} />
          <TextBone variant="meta" width={88} />
        </View>
      </Card>

      <View testID="skeleton-home-facts" style={spendHeroStyles.facts}>
        {[0, 1].map((i) => (
          <Card key={i} divided={false} style={[spendHeroStyles.fact, surface]}>
            <TextBone variant="label" width="55%" />
            <TextBone variant="numericMedium" width="80%" style={spendHeroStyles.factValue} />
          </Card>
        ))}
      </View>
      <View testID="skeleton-home-finance" style={spendHeroStyles.facts}>
        {[0, 1].map((i) => (
          <Card key={i} divided={false} style={[spendHeroStyles.fact, surface]}>
            <TextBone variant="label" width="55%" />
            <TextBone variant="numericMedium" width="80%" style={spendHeroStyles.factValue} />
          </Card>
        ))}
      </View>

      <View style={homeSectionHeadStyles.row}>
        <TextBone variant="subtitle" width={88} />
        <TextBone variant="label" width={48} />
      </View>
      <View testID="skeleton-home-recent">
        {HOME_RECENT.map((rows, d) => (
          <View key={d} style={d > 0 ? recentDaysStyles.group : null}>
            <View style={recentDaysStyles.dayHead}>
              <TextBone variant="label" width={80} />
              <TextBone variant="numericSmall" width={64} />
            </View>
            <Card divided={false} style={surface}>
              {Array.from({ length: rows }).map((_, i) => (
                <View key={i} testID="skeleton-home-row" style={recentDaysStyles.entry}>
                  <Bone width={40} height={40} radius={radius.tile} />
                  <View style={recentDaysStyles.entryMain}>
                    <TextBone variant="bodyMedium" width={i % 2 ? '45%' : '60%'} />
                    <TextBone variant="meta" width="35%" style={recentDaysStyles.entryMeta} />
                  </View>
                  <TextBone variant="numeric" width={64} />
                </View>
              ))}
            </Card>
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

export function PeopleSkeleton() {
  const colors = useTheme();
  let row = 0;
  return (
    <Skeleton testID="skeleton-people" style={styles.people}>
      <View style={styles.peopleTop}>
        <View
          testID="skeleton-people-search"
          style={[peopleKitStyles.search, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}
        >
          <Bone circle={20} />
          <TextBone variant="input" width="40%" />
        </View>
        <Bone
          testID="skeleton-people-segments"
          width="100%"
          height={controlHeight.input}
          radius={radius.pill}
        />
        <View testID="skeleton-people-actions" style={styles.pair}>
          {[0, 1].map((i) => (
            <PillShell key={i}>
              <Bone circle={20} />
              <TextBone variant="bodyStrong" width={56} />
            </PillShell>
          ))}
        </View>
        <Bone
          testID="skeleton-people-month"
          width="100%"
          height={minTouchTarget}
          radius={radius.pill}
        />
      </View>
      {PEOPLE_SECTIONS.map((count, s) => (
        <Fragment key={s}>
          {s > 0 ? <View style={styles.sectionGap} /> : null}
          <View testID="skeleton-people-section" style={peopleKitStyles.sectionHead}>
            <TextBone variant="subtitle" width={120} />
            <TextBone variant="numericSmall" width={80} />
          </View>
          <SurfaceCard>
            {Array.from({ length: count }).map((_, i) => {
              const remind = s === 0;
              const key = row++;
              return (
                <View key={key} testID="skeleton-people-row">
                  <RowDivider first={i === 0} />
                  <View style={[peopleListRowStyles.wrap, remind && peopleListRowStyles.wrapRemind]}>
                    <View style={peopleListRowStyles.row}>
                      <Bone circle={PEOPLE_AVATAR} />
                      <View style={peopleListRowStyles.body}>
                        <TextBone variant="subtitle" width={key % 2 ? '45%' : '60%'} />
                        <TextBone variant="meta" width="40%" />
                      </View>
                      <View style={peopleListRowStyles.amountCol}>
                        <TextBone variant="numeric" width={72} />
                        <TextBone variant="stamp" width={48} />
                      </View>
                    </View>
                    {remind ? (
                      <View style={peopleListRowStyles.remind}>
                        <Bone circle={52} testID="skeleton-people-round" />
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </SurfaceCard>
        </Fragment>
      ))}
    </Skeleton>
  );
}

export function PersonSkeleton() {
  const colors = useTheme();
  return (
    <Skeleton testID="skeleton-person" style={styles.person}>
      <View testID="skeleton-person-identity" style={styles.identity}>
        <Bone circle={56} />
        <View style={styles.identityText}>
          <TextBone variant="screenTitle" width="60%" />
          <TextBone variant="caption" width="40%" />
        </View>
      </View>
      <View
        testID="skeleton-person-hero"
        style={[
          summaryCardStyles.card,
          summaryCardStyles.compactCard,
          styles.personHero,
          { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
        ]}
      >
        <View style={summaryCardStyles.compactTop}>
          <Bone circle={COMPACT_SUMMARY.badge} />
          <View style={summaryCardStyles.compactText}>
            <TextBone variant="bodyStrong" width="80%" />
            <TextBone variant="meta" width="55%" />
          </View>
          <Bone width={104} height={COMPACT_SUMMARY.amountLineHeight} radius={radius.sm} />
        </View>
        <View style={[summaryCardStyles.compactDivider, { backgroundColor: colors.borderSoft }]} />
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
        <View style={[summaryCardStyles.compactDivider, { backgroundColor: colors.borderSoft }]} />
        <View style={summaryCardStyles.action}>
          <TextBone variant="label" width={120} />
          <Bone width={SUMMARY_ACTION_ICON} height={SUMMARY_ACTION_ICON} radius={radius.sm} />
        </View>
      </View>
      <View style={styles.pairTop}>
        <View style={styles.pair}>
          <Bone width={0} height={56} radius={radius.pill} style={styles.flex} />
          <Bone width={0} height={56} radius={radius.pill} style={styles.flex} />
        </View>
      </View>
      <View style={peopleKitStyles.sectionHead}>
        <TextBone variant="subtitle" width={96} />
        <TextBone variant="label" width={64} />
      </View>
      <View style={personTimelineStyles.section}>
        <View style={[personTimelineStyles.groupHead, personTimelineStyles.groupMonth]}>
          <View style={personTimelineStyles.groupLabel}>
            <TextBone variant="label" width={96} />
          </View>
          <TextBone variant="numericSmall" width={56} />
        </View>
        <SurfaceCard>
          {Array.from({ length: PERSON_ROWS }).map((_, i) => (
            <View key={i} testID="skeleton-person-row">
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
                <View style={personTimelineStyles.amtCol}>
                  <TextBone variant="numeric" width={72} />
                  <TextBone variant="stamp" width={88} />
                </View>
              </View>
            </View>
          ))}
        </SurfaceCard>
      </View>
    </Skeleton>
  );
}

export function ReportsSkeleton() {
  const colors = useTheme();
  const cardBg = { backgroundColor: colors.bgSurface };
  return (
    <Skeleton testID="skeleton-reports" style={styles.reports}>
      <Card divided={false} style={[styles.reportCard, cardBg]}>
        <View testID="skeleton-reports-hero">
          <TextBone variant="meta" width={120} />
          <TextBone variant="heroAmount" width={200} style={styles.heroGap} />
          <TextBone variant="caption" width="65%" style={styles.trendGap} />
          <View style={styles.stats}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={styles.stat}>
                <TextBone variant="meta" width="70%" />
                <TextBone variant="numeric" width="85%" />
              </View>
            ))}
          </View>
        </View>
      </Card>
      <Card divided={false} style={[styles.reportCard, styles.chartCard, cardBg]}>
        <View testID="skeleton-reports-cashflow" style={styles.cashflow}>
          <TextBone variant="label" width={120} />
          {[1, 0.6].map((w) => (
            <View key={w} style={styles.cashflowRow}>
              <View style={styles.cashflowHead}>
                <TextBone variant="bodyStrong" width={64} />
                <TextBone variant="numericSmall" width={72} />
              </View>
              <Bone width={`${w * 100}%`} height={CASHFLOW_BAR_HEIGHT} radius={radius.pill} />
            </View>
          ))}
          <View style={styles.cashflowHead}>
            <TextBone variant="bodyStrong" width={40} />
            <TextBone variant="numeric" width={80} />
          </View>
        </View>
      </Card>
      <Card divided={false} style={[styles.reportCard, styles.chartCard, cardBg]}>
        <TextBone variant="label" width={120} />
        <View testID="skeleton-reports-chart" style={styles.bars}>
          {REPORT_BARS.map((f, i) => (
            <View key={i} style={styles.slot}>
              <Bone width="100%" height={Math.round(f * DAILY_CHART_HEIGHT)} radius={radius.pill} style={styles.bar} />
            </View>
          ))}
        </View>
      </Card>
      <View style={reportsSectionHeadStyles.row}>
        <TextBone variant="subtitle" width={160} />
        <TextBone variant="label" width={72} />
      </View>
      <Card divided={false} style={[styles.listCard, cardBg]}>
        {REPORT_ROWS.map((w, i) => (
          <View key={i} testID="skeleton-reports-row" style={categoryBarRowStyles.row}>
            <View style={categoryBarRowStyles.top}>
              <TextBone variant="listItem" width="40%" style={categoryBarRowStyles.label} />
              <TextBone variant="bodyStrong" width={72} />
              <TextBone variant="meta" width={32} />
            </View>
            <Bone width={`${w * 100}%`} height={6} radius={radius.pill} />
          </View>
        ))}
      </Card>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  home: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  ribbon: { marginTop: spacing.sm },
  people: { paddingHorizontal: GUTTER },
  peopleTop: { gap: spacing.stackGap, paddingTop: spacing.sm },
  sectionGap: { height: spacing.xs },
  pair: { flexDirection: 'row', gap: spacing.stackGap },
  person: { paddingHorizontal: GUTTER },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 2 },
  identityText: { flex: 1, minWidth: 0 },
  personHero: { marginTop: spacing.md },
  pairTop: { marginTop: spacing.stackGap },
  reports: { paddingHorizontal: spacing.screen, paddingTop: spacing.stackGap },
  reportCard: { padding: spacing.md },
  chartCard: { marginTop: spacing.stackGap, gap: spacing.sm },
  heroGap: { marginTop: spacing.xs },
  trendGap: { marginTop: spacing.sm },
  stats: { flexDirection: 'row', columnGap: spacing.lg, marginTop: spacing.stackGap },
  stat: { flexGrow: 1, flexBasis: 0, gap: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: DAILY_CHART_HEIGHT },
  slot: { flex: 1, alignItems: 'center', paddingHorizontal: 1 },
  bar: { maxWidth: 8 },
  listCard: { paddingVertical: spacing.xs, overflow: 'hidden' },
  cashflow: { gap: spacing.sm },
  cashflowRow: { gap: spacing.xs },
  cashflowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
