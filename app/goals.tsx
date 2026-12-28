import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DoneGoalRow, GoalCard, GoalsSkeleton, GoalSummaryCard } from '../src/components/goals';
import { Icon } from '../src/components/icons';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { GUTTER, SurfaceCard } from '../src/components/people/kit';
import { SkeletonSwap } from '../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../src/components/skeleton/useScreenStatus';
import {
  ActionButton,
  AppText,
  EmptyState,
  ScreenHeader,
  splitAmount,
} from '../src/components/ui';
import { useT } from '../src/i18n';
import { goalsOverview } from '../src/lib/goalMeta';
import { formatPercent } from '../src/lib/goalProgress';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { safePush } from '../src/lib/navGuard';
import { useGoalsStore } from '../src/store/useGoalsStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { minTouchTarget, spacing, useTheme } from '../src/theme';

export default function Goals() {
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  useSettingsStore((s) => s.currencyCode);
  const hydrated = useGoalsStore((s) => s.hydrated);
  const goals = useGoalsStore((s) => s.goals);
  const entries = useGoalsStore((s) => s.entries);
  const overview = useMemo(() => goalsOverview(goals, entries), [goals, entries]);
  const { status } = useScreenStatus(hydrated);
  const [showDone, setShowDone] = useState(false);
  const empty = overview.active.length === 0 && overview.done.length === 0;

  function newGoal() {
    haptics.tap();
    safePush('/add-goal');
  }

  function open(id: string) {
    haptics.tap();
    safePush(`/goal/${id}`);
  }

  const saved = splitAmount(overview.totalSaved);
  const percent = formatPercent(Math.floor(overview.fraction * 100));
  const doneLabel = showDone ? t('goals.completedHide') : t('goals.completedShow');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        backLabel={t('goals.back')}
        title={t('goals.title')}
        right={
          !empty ? (
            <ActionButton
              size="sm"
              variant="secondary"
              icon="plus"
              label={t('goals.new')}
              onPress={newGoal}
              testID="goals-new"
              style={styles.headerAction}
            />
          ) : undefined
        }
      />
      <SkeletonSwap loading={status === 'loading'} skeleton={<GoalsSkeleton />}>
        {empty ? (
          <EmptyState
            icon="gift"
            title={t('goals.empty.title')}
            body={t('goals.empty.body')}
            ctaLabel={t('goals.empty.cta')}
            onPress={newGoal}
            style={styles.pad}
          />
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.pad,
              styles.content,
              { paddingBottom: insets.bottom + spacing.xxl },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <FadeInUpView index={0}>
              <GoalSummaryCard
                testID="goals-summary"
                fraction={overview.fraction}
                barColor={colors.accent}
                barTestID="goals-summary-bar"
                leading={<Icon name="lock" size={20} color={colors.textPrimary} />}
                eyebrow={t('goals.summary.saved')}
                trailing={t('goals.summary.active', { count: overview.active.length })}
                valuePrefix={saved.symbol}
                value={saved.number}
                accessibilityLabel={t('goals.summary.a11y', {
                  saved: formatAmount(overview.totalSaved),
                  target: formatAmount(overview.totalTarget),
                  percent,
                })}
                stats={[
                  {
                    key: 'target',
                    label: t('goals.summary.target'),
                    value: formatAmount(overview.totalTarget),
                  },
                  { key: 'percent', label: t('goals.detail.saved'), value: percent },
                ]}
              />
            </FadeInUpView>

            <View style={styles.list}>
              {overview.active.map((row, i) => (
                <FadeInUpView key={row.goal.id} index={i + 1}>
                  <GoalCard row={row} onPress={() => open(row.goal.id)} />
                </FadeInUpView>
              ))}
            </View>

            {overview.done.length > 0 ? (
              <View style={styles.done}>
                <Pressable
                  onPress={() => {
                    haptics.select();
                    setShowDone((v) => !v);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showDone }}
                  accessibilityLabel={doneLabel}
                  testID="goals-done-toggle"
                  style={({ pressed }) => [styles.doneHead, pressed && styles.pressed]}
                >
                  <AppText
                    variant="label"
                    tone="secondary"
                    numberOfLines={1}
                    style={styles.doneTitle}
                  >
                    {`${t('goals.completedSection')} · ${overview.done.length}`}
                  </AppText>
                  <Icon
                    name={showDone ? 'chevronup' : 'chevrondown'}
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
                {showDone ? (
                  <SurfaceCard>
                    {overview.done.map((row, i) => (
                      <DoneGoalRow
                        key={row.goal.id}
                        row={row}
                        first={i === 0}
                        onPress={() => open(row.goal.id)}
                      />
                    ))}
                  </SurfaceCard>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        )}
      </SkeletonSwap>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { paddingHorizontal: GUTTER },
  headerAction: { marginRight: GUTTER - spacing.sm },
  content: { paddingTop: spacing.sm },
  list: { marginTop: spacing.md, gap: spacing.stackGap },
  done: { marginTop: spacing.md, gap: spacing.sm },
  doneHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.xs,
  },
  doneTitle: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
});
