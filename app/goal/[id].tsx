import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GoalDetailSkeleton,
  GoalEntrySheet,
  type GoalEntryKind,
  GoalSummaryCard,
  MarkBoughtSheet,
  useGoalColor,
} from '../../src/components/goals';
import { Icon, type IconName } from '../../src/components/icons';
import { EnterView } from '../../src/components/motion/EnterView';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import { useSystemReduceMotion } from '../../src/components/motion/useSystemReduceMotion';
import { GUTTER, PillButton, SectionHead, SurfaceCard } from '../../src/components/people/kit';
import { SkeletonSwap } from '../../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../../src/components/skeleton/useScreenStatus';
import {
  AppText,
  GroupHeader,
  ICON_TILE,
  IconButton,
  IconTile,
  OptionSheet,
  ScreenHeader,
  splitAmount,
} from '../../src/components/ui';
import type { SheetOption } from '../../src/components/ui';
import { useLanguage, useT } from '../../src/i18n';
import { dayLabelForIso, formatDisplayDate } from '../../src/lib/dateGroup';
import { goalIconOrDefault, groupGoalEntriesByDay, justReached } from '../../src/lib/goalMeta';
import { formatPercent, type GoalEntryItem } from '../../src/lib/goalProgress';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safeBack, safePush } from '../../src/lib/navGuard';
import { showActionError } from '../../src/lib/saveError';
import { useGoalEntries, useGoalProgress } from '../../src/store/financeSelectors';
import { useAccountsStore } from '../../src/store/useAccountsStore';
import {
  deleteGoalEntryWithUndo,
  deleteGoalWithUndo,
  useGoalsStore,
} from '../../src/store/useGoalsStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import {
  borderWidth,
  fontFamily,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../../src/theme';

const SHEET_HANDOFF_MS = 260;

const ENTRY_ICON: Record<GoalEntryItem['kind'], IconName> = {
  deposit: 'plus',
  withdraw: 'minus',
  purchase: 'bag',
};

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useSystemReduceMotion();
  useSettingsStore((s) => s.currencyCode);
  const hydrated = useGoalsStore((s) => s.hydrated);
  const goal = useGoalsStore((s) => s.goals.find((g) => g.id === id && !g.deletedAt));
  const entries = useGoalEntries(id);
  const progress = useGoalProgress(id);
  const accounts = useAccountsStore((s) => s.accounts);
  const tint = useGoalColor(goal?.color ?? '');
  const days = useMemo(() => groupGoalEntriesByDay(entries), [entries]);
  const { status } = useScreenStatus(hydrated);

  const [sheet, setSheet] = useState<GoalEntryKind | null>(null);
  const [boughtOpen, setBoughtOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [selected, setSelected] = useState<GoalEntryItem | null>(null);
  const [editing, setEditing] = useState<GoalEntryItem | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const lastProgress = useRef(progress);

  useEffect(() => {
    if (justReached(lastProgress.current, progress)) {
      haptics.success();
      setCelebrate((n) => n + 1);
    }
    lastProgress.current = progress;
  }, [progress]);

  const accountName = (accountId: string) =>
    accounts.find((a) => a.id === accountId)?.name ?? t('accounts.picker.choose');

  if (!goal || !progress) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        <ScreenHeader backLabel={t('goals.back')} />
        {hydrated && status === 'success' ? (
          <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
            {t('goals.detail.missing')}
          </AppText>
        ) : (
          <GoalDetailSkeleton />
        )}
      </SafeAreaView>
    );
  }

  const goalId = goal.id;
  const active = goal.status === 'active';
  const saved = splitAmount(progress.saved);
  const percent = formatPercent(progress.percent);
  const plan =
    active && progress.overdue
      ? t('goals.card.overdue')
      : active && progress.monthlyNeeded && goal.targetDate !== undefined
        ? t('goals.card.monthly', {
            amount: formatAmount(progress.monthlyNeeded),
            date: formatDisplayDate(new Date(goal.targetDate), language),
          })
        : undefined;

  function openSheet(kind: GoalEntryKind) {
    setEditing(null);
    setSheet(kind);
  }

  function editEntry(entry: GoalEntryItem) {
    setSelected(null);
    setTimeout(() => {
      setEditing(entry);
      setSheet(entry.kind === 'withdraw' ? 'withdraw' : 'deposit');
    }, SHEET_HANDOFF_MS);
  }

  function editGoal() {
    setMoreOpen(false);
    haptics.tap();
    safePush(`/add-goal?id=${goalId}`);
  }

  function deleteGoal() {
    setMoreOpen(false);
    setTimeout(() => {
      deleteGoalWithUndo(goalId).then((ok) => {
        if (ok) safeBack();
      });
    }, SHEET_HANDOFF_MS);
  }

  function toggleArchive() {
    setMoreOpen(false);
    const next = goal?.status === 'archived' ? 'active' : 'archived';
    useGoalsStore
      .getState()
      .setStatus(goalId, next)
      .then(() => haptics.success())
      .catch((error) => showActionError(t('goals.error.status'), error));
  }

  function deleteEntry(entry: GoalEntryItem) {
    setSelected(null);
    setTimeout(() => {
      deleteGoalEntryWithUndo(entry.id).then((ok) => {
        if (ok) haptics.success();
      });
    }, SHEET_HANDOFF_MS);
  }

  const moreOptions: SheetOption[] = [
    { key: 'edit', icon: 'edit', title: t('goals.detail.edit'), onPress: editGoal },
    ...(goal.status !== 'completed'
      ? [
          {
            key: 'archive',
            icon: 'lock' as IconName,
            title:
              goal.status === 'archived' ? t('goals.detail.unarchive') : t('goals.detail.archive'),
            onPress: toggleArchive,
          },
        ]
      : []),
    {
      key: 'delete',
      icon: 'trash',
      title: t('goals.detail.delete'),
      body: t('goals.detail.deleteBody'),
      danger: true,
      onPress: deleteGoal,
    },
  ];

  const entryOptions: SheetOption[] =
    selected && selected.kind !== 'purchase' && active
      ? [
          {
            key: 'edit',
            icon: 'edit' as IconName,
            title: t('goals.detail.entryEdit'),
            onPress: () => editEntry(selected),
          },
          {
            key: 'delete',
            icon: 'trash' as IconName,
            title: t('goals.detail.entryDelete'),
            body: t('goals.detail.entryDeleteBody'),
            danger: true,
            onPress: () => deleteEntry(selected),
          },
        ]
      : [
          {
            key: 'locked',
            icon: 'info',
            title: t('goals.detail.purchaseLocked'),
            disabled: true,
            onPress: () => undefined,
          },
        ];

  const banner = (() => {
    if (goal.status === 'completed')
      return {
        title: t('goals.status.completed'),
        body: t('goals.detail.completedBody', {
          date: formatDisplayDate(new Date(goal.completedAt ?? goal.createdAt), language),
        }),
      };
    if (goal.status === 'archived')
      return { title: t('goals.status.archived'), body: t('goals.detail.archivedBody') };
    if (progress.isReached)
      return { title: t('goals.detail.reached'), body: t('goals.detail.reachedBody') };
    return null;
  })();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        backLabel={t('goals.back')}
        title={goal.name}
        right={
          <IconButton
            icon="more"
            accessibilityLabel={t('goals.detail.more')}
            onPress={() => {
              haptics.tap();
              setMoreOpen(true);
            }}
          />
        }
      />
      <SkeletonSwap loading={status === 'loading'} skeleton={<GoalDetailSkeleton />}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + spacing.xxl }]}
          showsVerticalScrollIndicator={false}
        >
          <FadeInUpView index={0}>
            <GoalSummaryCard
              testID="goal-summary"
              fraction={progress.fraction}
              barColor={tint}
              barTestID="goal-progress"
              leading={<Icon name={goalIconOrDefault(goal.icon)} size={20} color={tint} />}
              eyebrow={t('goals.detail.saved')}
              trailing={t('goals.detail.percent', { percent })}
              valuePrefix={saved.symbol}
              value={saved.number}
              accessibilityLabel={t('goals.card.a11y', {
                name: goal.name,
                saved: formatAmount(progress.saved),
                target: formatAmount(goal.targetAmount),
                percent,
              })}
              stats={[
                {
                  key: 'target',
                  label: t('goals.detail.target'),
                  value: formatAmount(goal.targetAmount),
                },
                {
                  key: 'left',
                  label: t('goals.detail.left'),
                  value: formatAmount(progress.remaining),
                },
              ]}
            />
            {plan ? (
              <AppText variant="meta" tone="tertiary" style={styles.plan}>
                {plan}
              </AppText>
            ) : null}
          </FadeInUpView>

          {banner ? (
            <EnterView
              key={`banner-${celebrate}`}
              enabled={!reduceMotion}
              duration={250}
              fromScale={0.96}
              testID="goal-banner"
              style={[
                styles.banner,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
              ]}
            >
              <EnterView
                key={`check-${celebrate}`}
                enabled={!reduceMotion}
                duration={300}
                delay={80}
                fromScale={0.6}
                style={[
                  styles.check,
                  {
                    backgroundColor:
                      goal.status === 'archived' ? colors.bgSurfaceAlt : colors.accent,
                  },
                ]}
              >
                <Icon
                  name={goal.status === 'archived' ? 'lock' : 'check'}
                  size={18}
                  color={goal.status === 'archived' ? colors.textSecondary : colors.onAccent}
                  strokeWidth={2.4}
                />
              </EnterView>
              <View style={styles.bannerText}>
                <AppText variant="bodyStrong">{banner.title}</AppText>
                <AppText variant="meta" tone="secondary">
                  {banner.body}
                </AppText>
              </View>
            </EnterView>
          ) : null}

          {active ? (
            <FadeInUpView index={1} style={styles.actions}>
              <View style={styles.pair}>
                <PillButton
                  variant="ink"
                  flex
                  icon="plus"
                  label={t('goals.detail.addMoney')}
                  onPress={() => openSheet('deposit')}
                />
                <PillButton
                  flex
                  icon="minus"
                  label={t('goals.detail.withdraw')}
                  onPress={() => openSheet('withdraw')}
                />
              </View>
              {progress.saved > 0 ? (
                <PillButton
                  variant={progress.isReached ? 'lime' : 'outline'}
                  size="sm"
                  icon="bag"
                  label={t('goals.detail.markBought')}
                  onPress={() => setBoughtOpen(true)}
                />
              ) : null}
            </FadeInUpView>
          ) : null}

          <SectionHead title={t('goals.detail.history')} />
          {days.length === 0 ? (
            <AppText variant="caption" tone="secondary" style={styles.none}>
              {t('goals.detail.noHistory')}
            </AppText>
          ) : (
            days.map((day) => (
              <View key={day.key} style={styles.section}>
                <GroupHeader
                  variant="day"
                  title={dayLabelForIso(day.date, language)}
                  total={`${day.net > 0 ? '+ ' : day.net < 0 ? '− ' : ''}${formatAmount(Math.abs(day.net))}`}
                  style={styles.groupHead}
                  testID={`goal-day-${day.key}`}
                />
                <SurfaceCard>
                  {day.entries.map((entry, i) => {
                    const what = t(`goals.entry.${entry.kind}`);
                    const account = accountName(entry.accountId);
                    const note = entry.note?.trim();
                    const sign =
                      entry.kind === 'deposit' ? '+ ' : entry.kind === 'withdraw' ? '− ' : '';
                    return (
                      <View key={entry.id}>
                        {i > 0 && (
                          <View style={[styles.divider, { backgroundColor: colors.borderSoft }]} />
                        )}
                        <Pressable
                          onPress={() => {
                            haptics.select();
                            setSelected(entry);
                          }}
                          testID={`goal-entry-${entry.id}`}
                          accessibilityRole="button"
                          accessibilityLabel={t('goals.detail.entryA11y', {
                            what,
                            amount: formatAmount(entry.amount),
                            account,
                            time: entry.time,
                          })}
                          style={({ pressed }) => [
                            styles.row,
                            pressed && { backgroundColor: colors.bgPressed },
                          ]}
                        >
                          <IconTile
                            icon={ENTRY_ICON[entry.kind]}
                            color={entry.kind === 'deposit' ? colors.moneyIn : colors.textPrimary}
                            background={
                              entry.kind === 'deposit' ? colors.moneyInSoft : colors.bgSurfaceAlt
                            }
                          />
                          <View style={styles.main}>
                            <Text
                              style={[textStyles.bodyStrong, { color: colors.textPrimary }]}
                              numberOfLines={1}
                              maxFontSizeMultiplier={maxFontScale.bodyStrong}
                            >
                              {note || what}
                            </Text>
                            <Text
                              style={[textStyles.meta, { color: colors.textTertiary }]}
                              numberOfLines={1}
                              maxFontSizeMultiplier={maxFontScale.meta}
                            >
                              {[note ? what : undefined, account, entry.time]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </View>
                          <Text
                            style={[
                              textStyles.numeric,
                              styles.amount,
                              {
                                color:
                                  entry.kind === 'deposit' ? colors.moneyIn : colors.textPrimary,
                              },
                            ]}
                            numberOfLines={1}
                            maxFontSizeMultiplier={maxFontScale.numeric}
                          >
                            {`${sign}${formatAmount(entry.amount)}`}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </SurfaceCard>
              </View>
            ))
          )}
        </ScrollView>
      </SkeletonSwap>

      <GoalEntrySheet
        visible={sheet !== null}
        goalId={goalId}
        kind={sheet ?? 'deposit'}
        entry={editing ?? undefined}
        onClose={() => setSheet(null)}
      />
      <MarkBoughtSheet
        visible={boughtOpen}
        goalId={goalId}
        onClose={() => setBoughtOpen(false)}
        onDone={() => setCelebrate((n) => n + 1)}
      />
      <OptionSheet
        visible={moreOpen}
        title={goal.name}
        onClose={() => setMoreOpen(false)}
        options={moreOptions}
      />
      <OptionSheet
        visible={!!selected}
        title={t('goals.detail.entryTitle')}
        subtitle={
          selected
            ? t(`goals.detail.entrySummary.${selected.kind}`, {
                amount: formatAmount(selected.amount),
                date: formatDisplayDate(new Date(selected.occurredAt), language),
              })
            : undefined
        }
        onClose={() => setSelected(null)}
        options={entryOptions}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { paddingHorizontal: GUTTER, paddingTop: spacing.sm },
  missing: { marginTop: spacing.xl, paddingHorizontal: GUTTER },
  plan: { marginTop: spacing.sm, paddingHorizontal: spacing.xs },
  banner: {
    marginTop: spacing.stackGap,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
  },
  check: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: { flex: 1, minWidth: 0, gap: 2 },
  actions: { marginTop: spacing.stackGap, gap: spacing.sm + 2 },
  pair: { flexDirection: 'row', gap: spacing.sm + 2 },
  none: { paddingHorizontal: spacing.xs },
  section: { marginTop: spacing.sm },
  groupHead: { paddingTop: spacing.xs },
  divider: {
    height: borderWidth.hairline,
    marginLeft: spacing.md + ICON_TILE + spacing.stackGap,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    minHeight: 60,
  },
  main: { flex: 1, minWidth: 0, gap: 2 },
  amount: { flexShrink: 0, fontFamily: fontFamily.bodyBold },
});
