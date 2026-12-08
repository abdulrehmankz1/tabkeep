import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBatchSource } from '../src/components/BatchSourceSheet';
import { EmptyState } from '../src/components/EmptyState';
import { OptionSheet } from '../src/components/OptionSheet';
import { Icon } from '../src/components/icons';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { summarize } from '../src/lib/batchQueue';
import { haptics } from '../src/lib/haptics';
import {
  computeLogTotals,
  emptyLogRow,
  formatLogMonth,
  formatLogNumber,
  LogSheet,
} from '../src/lib/logSheet';
import {
  downloadAllLogSheetsCsv,
  downloadAllLogSheetsExcel,
  runDownload,
} from '../src/lib/logSheetExport';
import { countFlags } from '../src/lib/logSheetParser';
import { safePush } from '../src/lib/navGuard';
import { useBatchScanStore } from '../src/store/useBatchScanStore';
import { getDefaultLogColumns } from '../src/store/useLogColumnsStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';

const SHEET_CLOSE_MS = 350;

export default function LogSheets() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const sheets = useLogSheetsStore((s) => s.sheets);
  const setDraft = useLogSheetsStore((s) => s.setDraft);
  const [exporting, setExporting] = useState(false);
  const [exportChoice, setExportChoice] = useState(false);
  const batchItems = useBatchScanStore((s) => s.items);
  const batchPaused = useBatchScanStore((s) => s.paused);
  const batch = useMemo(() => summarize(batchItems), [batchItems]);
  const batchSource = useBatchSource(true);

  function handleExportAll() {
    if (exporting || sheets.length === 0) return;
    haptics.tap();
    setExportChoice(true);
  }

  async function exportAs(format: 'xlsx' | 'csv') {
    haptics.tap();
    setExportChoice(false);
    setExporting(true);
    // Let the sheet finish closing before the folder picker or share sheet opens.
    await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
    if (format === 'xlsx') await runDownload(() => downloadAllLogSheetsExcel(sheets), 'Excel');
    else await runDownload(() => downloadAllLogSheetsCsv(sheets), 'CSV');
    setExporting(false);
  }

  function handleScan() {
    haptics.tap();
    safePush('/scan-log-sheet');
  }

  function handleManual() {
    haptics.tap();
    setDraft({
      title: 'Log sheet',
      month: new Date().toISOString().slice(0, 7),
      rows: [emptyLogRow()],
      columns: getDefaultLogColumns(),
    });
    safePush('/log-sheet-review');
  }

  function handleOpenBatch() {
    haptics.tap();
    safePush('/log-sheet-batch');
  }

  function handleOpen(sheet: LogSheet) {
    haptics.tap();
    safePush({ pathname: '/log-sheet/[id]', params: { id: sheet.id } });
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('logsheets.title')}
        right={
          <View style={styles.headerActions}>
            {sheets.length >= 2 && (
              <Pressable
                onPress={() => {
                  haptics.tap();
                  safePush('/log-sheet-merge');
                }}
                style={styles.headerBtn}
                accessibilityRole="button"
                accessibilityLabel={t('logsheets.merge')}
              >
                <Text style={styles.headerAction}>{t('logsheets.merge')}</Text>
              </Pressable>
            )}
            {sheets.length > 0 ? (
              <Pressable
                onPress={handleExportAll}
                disabled={exporting}
                accessibilityRole="button"
                accessibilityLabel={t('logsheets.exportAll')}
                style={[styles.headerBtn, { opacity: exporting ? 0.4 : 1 }]}
              >
                <Icon name="arrowout" size={22} color={colors.textPrimary} />
              </Pressable>
            ) : null}
          </View>
        }
      />

      {batch.total > 0 && (
        <Pressable style={styles.batchBanner} onPress={handleOpenBatch} accessibilityRole="button">
          <View style={styles.batchBannerIcon}>
            <Icon name={batch.finished ? 'check' : 'sync'} size={16} color={colors.textPrimary} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.batchBannerTitle}>
              {batch.finished
                ? t('logsheets.batch.finished')
                : batchPaused
                  ? t('logsheets.batch.paused')
                  : t('logsheets.batch.reading')}
            </Text>
            <Text style={styles.cardMeta}>
              {t('logsheets.batch.progress', {
                done: batch.saved + batch.failed,
                total: batch.total,
              })}
              {batch.check > 0 ? ` · ${t('logsheets.toCheck', { count: batch.check })}` : ''}
              {batch.failed > 0 ? ` · ${t('logsheets.failedCount', { count: batch.failed })}` : ''}
            </Text>
          </View>
          <Icon name="chevronright" size={16} color={colors.textSecondary} />
        </Pressable>
      )}

      {sheets.length === 0 ? (
        <View style={styles.flex}>
          <EmptyState
            icon="table"
            title={t('logsheets.empty.title')}
            body={t('logsheets.empty.body')}
            ctaLabel={t('logsheets.empty.cta')}
            onPress={handleScan}
          />
        </View>
      ) : (
        <ScrollView style={styles.flex} contentContainerStyle={styles.list}>
          {sheets.map((sheet) => {
            const totals = computeLogTotals(sheet.rows);
            const checks = countFlags(sheet.rows, 'check');
            return (
              <Pressable key={sheet.id} style={styles.card} onPress={() => handleOpen(sheet)}>
                <View style={styles.cardIcon}>
                  <Icon name="table" size={18} color={colors.foil} />
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {sheet.title}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {formatLogMonth(sheet.month)} ·{' '}
                    {t('logsheets.rows', { count: sheet.rows.length })}
                  </Text>
                  <Text style={styles.cardStats}>
                    {t('logsheets.stats', {
                      hours: formatLogNumber(totals.rhRun),
                      amount: formatLogNumber(totals.kwhRun),
                    })}
                  </Text>
                  {checks > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {t('logsheets.toCheck', { count: checks })}
                      </Text>
                    </View>
                  )}
                </View>
                <Icon name="chevronright" size={16} color={colors.textSecondary} />
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.footer}>
        <Pressable style={styles.primaryButton} onPress={handleScan}>
          <Icon name="camera" size={18} color={colors.onBrand} />
          <Text style={styles.primaryButtonText}>{t('logsheets.scan')}</Text>
        </Pressable>
        <View style={styles.secondaryRow}>
          <Pressable style={[styles.secondaryButton, styles.flex]} onPress={batchSource.open}>
            <Icon name="image" size={16} color={colors.textPrimary} />
            <Text style={styles.secondaryButtonText}>{t('logsheets.scanMany')}</Text>
          </Pressable>
          <Pressable style={[styles.secondaryButton, styles.flex]} onPress={handleManual}>
            <Icon name="edit" size={16} color={colors.textPrimary} />
            <Text style={styles.secondaryButtonText}>{t('logsheets.manual')}</Text>
          </Pressable>
        </View>
      </View>
      {batchSource.sheet}
      <OptionSheet
        visible={exportChoice}
        title={t('logsheets.exportAll')}
        subtitle={t('logsheets.sheetCount', { count: sheets.length })}
        onClose={() => setExportChoice(false)}
        options={[
          {
            key: 'xlsx',
            icon: 'table',
            title: 'Excel (.xlsx)',
            body: t('logsheets.export.xlsxDesc'),
            onPress: () => exportAs('xlsx'),
          },
          {
            key: 'csv',
            icon: 'arrowout',
            title: 'CSV',
            body: t('logsheets.export.csvDesc'),
            onPress: () => exportAs('csv'),
          },
        ]}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bgPrimary },
    flex: { flex: 1 },
    title: { color: colors.textPrimary, fontSize: 19, fontFamily: fontFamily.headingSemiBold },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    headerBtn: {
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerAction: { color: colors.brand, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    list: { padding: spacing.md, gap: spacing.sm + 2 },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.rule,
      padding: spacing.sm + 6,
    },
    cardIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.foilSoft,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'flex-start',
    },
    cardBody: { flex: 1, gap: 2 },
    cardTitle: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    cardMeta: { color: colors.textSecondary, fontSize: 13.5 },
    cardStats: {
      color: colors.textPrimary,
      fontSize: 14.5,
      fontFamily: fontFamily.monoMedium,
      fontVariant: ['tabular-nums'],
      marginTop: 2,
    },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.foilSoft,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      marginTop: spacing.xs,
    },
    badgeText: { color: colors.warning, fontSize: 13, fontFamily: fontFamily.bodySemiBold },
    footer: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    primaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      backgroundColor: colors.brand,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
      borderRadius: radius.button,
      paddingVertical: spacing.sm + 7,
    },
    primaryButtonText: { color: colors.onBrand, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    secondaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: spacing.sm + 6,
    },
    secondaryRow: { flexDirection: 'row', gap: spacing.sm },
    batchBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      marginHorizontal: spacing.md,
      marginBottom: spacing.xs,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm + 4,
    },
    batchBannerIcon: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    batchBannerTitle: {
      color: colors.textPrimary,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    secondaryButtonText: {
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.bodyMedium,
    },
  });
