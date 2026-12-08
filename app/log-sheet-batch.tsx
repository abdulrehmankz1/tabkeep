import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CombineToggle, useBatchSource } from '../src/components/BatchSourceSheet';
import { EmptyState } from '../src/components/EmptyState';
import { Icon } from '../src/components/icons';
import { BatchItem, BatchSummary, estimateRemainingMs, summarize } from '../src/lib/batchQueue';
import { haptics } from '../src/lib/haptics';
import { safePush, safeBack } from '../src/lib/navGuard';
import { useBatchScanStore } from '../src/store/useBatchScanStore';
import { useDialogStore } from '../src/store/useDialogStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../src/theme';
import { t, useT } from '../src/i18n';

const DAILY_PAGE_LIMIT = 50;

const REASONS = new Set(['unclear', 'no-table', 'ai-busy', 'offline', 'error']);
const PAUSE_REASONS = new Set(['offline', 'ai-busy']);

const reasonText = (reason?: string) => t(reason && REASONS.has(reason) ? `logsheets.batch.reason.${reason}` : 'logsheets.batch.reason.default');

function formatEta(ms: number): string {
  if (ms <= 0) return '';
  const min = Math.round(ms / 60_000);
  if (min < 1) return t('logsheets.batch.eta.lessThanMin');
  if (min < 60) return t('logsheets.batch.eta.min', { min });
  return t('logsheets.batch.eta.hours', { h: Math.floor(min / 60), m: min % 60 });
}

function summaryText(s: BatchSummary): string {
  const parts = [t('logsheets.batch.pagesSaved', { count: s.saved })];
  if (s.check > 0) parts.push(t('logsheets.batch.needCheck', { count: s.check }));
  if (s.failed > 0) parts.push(t('logsheets.failedCount', { count: s.failed }));
  return parts.join(' · ');
}

function combinedSummaryText(s: BatchSummary, items: BatchItem[], entries: number): string {
  const checks = items.reduce((sum, i) => sum + (i.status === 'check' ? i.checkCount ?? 0 : 0), 0);
  const parts = [t('logsheets.batch.combinedSaved', { entries, pages: s.saved })];
  if (checks > 0) parts.push(t('logsheets.toCheck', { count: checks }));
  if (s.failed > 0) parts.push(t('logsheets.failedCount', { count: s.failed }));
  return parts.join(' · ');
}

export default function LogSheetBatch() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const queue = useBatchScanStore();
  const showDialog = useDialogStore((s) => s.show);
  const source = useBatchSource(false);
  const [now, setNow] = useState(() => Date.now());
  const summary = useMemo(() => summarize(queue.items), [queue.items]);
  const current = queue.items.find((i) => i.status === 'reading');
  const { autoResume, hydrated } = queue;
  const combinedSheet = useLogSheetsStore((s) => (queue.combinedSheetId ? s.sheets.find((x) => x.id === queue.combinedSheetId) : undefined));
  const combinedEntries = combinedSheet?.rows.length ?? 0;

  // Coming back to the screen restarts reading, and lifts an offline/busy pause (never a manual one).
  useFocusEffect(
    useCallback(() => {
      if (hydrated) autoResume();
    }, [hydrated, autoResume]),
  );

  useEffect(() => {
    if (!queue.running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [queue.running]);

  const processed = summary.saved + summary.failed;
  const progress = summary.total ? processed / summary.total : 0;
  const eta = queue.running && !queue.paused ? formatEta(estimateRemainingMs(queue, now)) : '';
  const pending = summary.waiting + summary.reading;

  function handlePauseResume() {
    haptics.tap();
    if (queue.paused) queue.resume();
    else queue.pause();
  }

  function handleRetryAll() {
    haptics.tap();
    queue.retryAllFailed();
  }

  function handleOpen(item: BatchItem) {
    if (item.sheetId) {
      haptics.tap();
      safePush({ pathname: '/log-sheet/[id]', params: { id: item.sheetId } });
    } else if (item.status === 'failed') {
      haptics.tap();
      queue.retry(item.id);
    }
  }

  function handleRemove(item: BatchItem) {
    const saved = Boolean(item.sheetId);
    showDialog({
      title: t('logsheets.batch.removeTitle', { page: item.page }),
      message: saved
        ? t('logsheets.batch.removeSavedMsg')
        : t('logsheets.batch.removeMsg'),
      confirmText: t('common.remove'),
      destructive: !saved,
      onConfirm: () => queue.remove(item.id),
    });
  }

  function handleCancel() {
    showDialog({
      title: pending > 0 ? t('logsheets.batch.cancelTitle') : t('logsheets.batch.clearTitle'),
      message:
        pending > 0
          ? `${t('logsheets.batch.discardUnread', { count: pending })} ${
              queue.combine ? t('logsheets.batch.combinedStays') : t('logsheets.batch.savedStay', { count: summary.saved })
            }`
          : `${queue.combine ? t('logsheets.batch.combinedStays') : t('logsheets.batch.savedStayAll')} ${t('logsheets.batch.failedDiscarded')}`,
      confirmText: pending > 0 ? t('logsheets.batch.cancelTitle') : t('common.clear'),
      destructive: pending > 0 || summary.failed > 0,
      onConfirm: () => {
        queue.clear();
        safeBack();
      },
    });
  }

  function handleFinish() {
    if (summary.failed > 0) return handleCancel();
    haptics.success();
    queue.clear();
    safeBack();
  }

  const statusLine = (() => {
    if (summary.finished) return queue.combine ? combinedSummaryText(summary, queue.items, combinedEntries) : summaryText(summary);
    if (queue.paused && queue.pauseReason) return t(PAUSE_REASONS.has(queue.pauseReason) ? `logsheets.batch.pause.${queue.pauseReason}` : 'logsheets.batch.paused.tap');
    if (queue.paused) return t('logsheets.batch.paused.tap');
    if (current) return `${t('logsheets.batch.readingPage', { page: current.page })}${current.startedAt ? ` · ${Math.max(0, Math.round((now - current.startedAt) / 1000))}s` : ''}`;
    return t('logsheets.batch.starting');
  })();

  const renderItem = ({ item }: { item: BatchItem }) => {
    const reading = item.status === 'reading';
    const subtitle = reading
      ? item.progressText ?? t('logsheets.batch.reading')
      : item.status === 'failed'
        ? reasonText(item.error)
        : item.status === 'waiting'
          ? item.error ? reasonText(item.error) : t('logsheets.batch.waiting')
          : queue.combine
            ? t('logsheets.batch.addedEntries', { count: item.entries ?? 0 })
            : t('logsheets.batch.savedAsSheet');
    return (
      <Pressable style={[styles.row, reading && styles.rowActive]} onPress={() => handleOpen(item)}>
        <Image source={{ uri: item.uri }} style={styles.thumb} resizeMethod="resize" />
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle}>{t('logsheets.batch.page', { page: item.page })}</Text>
          <Text style={[styles.rowMeta, item.status === 'failed' && { color: colors.moneyOut }]} numberOfLines={2}>
            {subtitle}
          </Text>
          <StatusChip item={item} styles={styles} colors={colors} />
        </View>
        {!reading && (
          <Pressable onPress={() => handleRemove(item)} hitSlop={10} accessibilityLabel={t('logsheets.batch.removeLabel', { page: item.page })}>
            <Icon name="x" size={16} color={colors.textSecondary} />
          </Pressable>
        )}
      </Pressable>
    );
  };

  if (summary.total === 0) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <Header styles={styles} colors={colors} />
        <EmptyState
          icon="image"
          title={t('logsheets.batch.emptyTitle')}
          body={`${t('logsheets.batch.emptyBody')} ${
            queue.combine ? t('logsheets.batch.emptyCombine') : t('logsheets.batch.emptySeparate')
          }`}
          ctaLabel={t('logsheets.batch.addPages')}
          onPress={source.open}
        />
        {source.sheet}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header styles={styles} colors={colors} onCancel={handleCancel} />

      <FlatList
        data={queue.items}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <Text style={styles.count}>
                {processed} <Text style={styles.countOf}>{t('logsheets.batch.ofPages', { total: summary.total })}</Text>
              </Text>
              {queue.running && !queue.paused && <ActivityIndicator size="small" color={colors.textSecondary} />}
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
            <Text style={styles.status} accessibilityLiveRegion="polite">
              {statusLine}
            </Text>
            {current?.progressText && !summary.finished ? <Text style={styles.live}>{current.progressText}</Text> : null}
            {eta ? <Text style={styles.eta}>{eta}</Text> : null}

            {queue.combine && combinedSheet ? (
              <Pressable
                style={styles.combined}
                onPress={() => {
                  haptics.tap();
                  safePush({ pathname: '/log-sheet/[id]', params: { id: combinedSheet.id } });
                }}
                accessibilityRole="link"
              >
                <Icon name="table" size={16} color={colors.textSecondary} />
                <Text style={styles.combinedText} numberOfLines={1}>
                  {t('logsheets.batch.combiningInto')} <Text style={styles.combinedTitle}>{combinedSheet.title}</Text> · {t('logsheets.merge.entries', { count: combinedEntries })}
                </Text>
                <Text style={styles.combinedLink}>{t('common.open')}</Text>
              </Pressable>
            ) : null}
            <CombineToggle />

            <View style={styles.chips}>
              {summary.saved > 0 && <Text style={[styles.pill, styles.pillGood]}>{t('logsheets.batch.savedCount', { count: summary.saved })}</Text>}
              {summary.check > 0 && <Text style={[styles.pill, styles.pillWarn]}>{t('logsheets.toCheck', { count: summary.check })}</Text>}
              {summary.failed > 0 && <Text style={[styles.pill, styles.pillBad]}>{t('logsheets.failedCount', { count: summary.failed })}</Text>}
            </View>

            {!summary.finished && (
              <View style={styles.hint}>
                <Icon name="info" size={14} color={colors.textSecondary} />
                <Text style={styles.hintText}>
                  {t('logsheets.batch.keepOpen')}
                  {pending > DAILY_PAGE_LIMIT ? ` ${t('logsheets.batch.dailyLimit', { limit: DAILY_PAGE_LIMIT })}` : ''}
                </Text>
              </View>
            )}

            <View style={styles.actions}>
              {summary.finished ? (
                <Pressable style={[styles.primary, styles.flex]} onPress={handleFinish}>
                  <Icon name="check" size={16} color={colors.onBrand} />
                  <Text style={styles.primaryText}>{t('common.done')}</Text>
                </Pressable>
              ) : (
                <Pressable style={[styles.primary, styles.flex]} onPress={handlePauseResume}>
                  {queue.paused && <Icon name="sync" size={16} color={colors.onBrand} />}
                  <Text style={styles.primaryText}>{queue.paused ? t('logsheets.batch.resume') : t('logsheets.batch.pause')}</Text>
                </Pressable>
              )}
              {summary.failed > 0 && (
                <Pressable style={[styles.secondary, styles.flex]} onPress={handleRetryAll}>
                  <Icon name="rotate" size={16} color={colors.textPrimary} />
                  <Text style={styles.secondaryText}>{t('logsheets.batch.retry', { count: summary.failed })}</Text>
                </Pressable>
              )}
              <Pressable style={[styles.secondary, styles.flex]} onPress={source.open}>
                <Icon name="plus" size={16} color={colors.textPrimary} />
                <Text style={styles.secondaryText}>{t('logsheets.batch.addPages')}</Text>
              </Pressable>
            </View>
          </View>
        }
      />
      {source.sheet}
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof createStyles>;

function Header({ styles, colors, onCancel }: { styles: Styles; colors: ThemeColors; onCancel?: () => void }) {
  const t = useT();
  return (
    <View style={styles.header}>
      <Pressable onPress={() => safeBack()} hitSlop={8} accessibilityLabel={t('common.back')}>
        <Icon name="chevronleft" size={22} color={colors.textPrimary} />
      </Pressable>
      <Text style={styles.title}>{t('logsheets.batch.title')}</Text>
      {onCancel ? (
        <Pressable onPress={onCancel} hitSlop={8} accessibilityLabel={t('logsheets.batch.cancelTitle')}>
          <Icon name="trash" size={20} color={colors.textPrimary} />
        </Pressable>
      ) : (
        <View style={{ width: 22 }} />
      )}
    </View>
  );
}

function StatusChip({ item, styles, colors }: { item: BatchItem; styles: Styles; colors: ThemeColors }) {
  const t = useT();
  switch (item.status) {
    case 'done':
      return <Text style={[styles.pill, styles.pillGood]}>{t('common.done')}</Text>;
    case 'check':
      return <Text style={[styles.pill, styles.pillWarn]}>{t('logsheets.toCheck', { count: item.checkCount ?? 0 })}</Text>;
    case 'failed':
      return <Text style={[styles.pill, styles.pillBad]}>{t('logsheets.batch.failedRetry')}</Text>;
    case 'reading':
      return (
        <View style={[styles.pillRow]}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
          <Text style={styles.rowMeta}>{t('logsheets.batch.readingShort')}</Text>
        </View>
      );
    default:
      return null;
  }
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bgPrimary },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
    },
    title: { color: colors.textPrimary, fontSize: 19, fontFamily: fontFamily.headingSemiBold },
    list: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
    summaryCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.rule,
      padding: spacing.md,
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    count: { color: colors.textPrimary, fontSize: 28, fontFamily: fontFamily.monoSemiBold, fontVariant: ['tabular-nums'] },
    countOf: { color: colors.textSecondary, fontSize: 16, fontFamily: fontFamily.bodyMedium },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 3, backgroundColor: colors.moneyIn },
    status: { color: colors.textPrimary, fontSize: 15, fontFamily: fontFamily.bodyMedium },
    live: { color: colors.textSecondary, fontSize: 14 },
    eta: { color: colors.textSecondary, fontSize: 14, fontFamily: fontFamily.monoMedium, fontVariant: ['tabular-nums'] },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
    pill: {
      alignSelf: 'flex-start',
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      fontSize: 13,
      fontFamily: fontFamily.bodySemiBold,
      overflow: 'hidden',
    },
    pillGood: { color: colors.moneyIn, backgroundColor: colors.moneyIn + '26' },
    pillWarn: { color: colors.warning, backgroundColor: colors.warning + '26' },
    pillBad: { color: colors.moneyOut, backgroundColor: colors.moneyOut + '26' },
    pillRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    combined: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm,
    },
    combinedText: { flex: 1, color: colors.textSecondary, fontSize: 14 },
    combinedTitle: { color: colors.textPrimary, fontFamily: fontFamily.bodySemiBold },
    combinedLink: { color: colors.brand, fontSize: 14, fontFamily: fontFamily.bodySemiBold },
    hint: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
    hintText: { flex: 1, color: colors.textSecondary, fontSize: 13.5, lineHeight: 18 },
    actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
    primary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      backgroundColor: colors.brand,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
      borderRadius: radius.button,
      paddingVertical: spacing.sm + 4,
    },
    primaryText: { color: colors.onBrand, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
    secondary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: spacing.sm + 3,
    },
    secondaryText: { color: colors.textPrimary, fontSize: 15, fontFamily: fontFamily.bodyMedium },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      padding: spacing.sm + 2,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    rowActive: { borderColor: colors.moneyIn },
    thumb: { width: 48, height: 64, borderRadius: 8, backgroundColor: colors.bgElevated },
    rowBody: { flex: 1, gap: 3 },
    rowTitle: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    rowMeta: { color: colors.textSecondary, fontSize: 13.5 },
  });
