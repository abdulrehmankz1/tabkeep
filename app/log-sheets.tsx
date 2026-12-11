import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBatchSource } from '../src/components/BatchSourceSheet';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { MAX_STAGGER_ITEMS } from '../src/components/motion/tokens';
import {
  ActionButton,
  Card,
  EmptyState,
  IconButton,
  OptionSheet,
  Row,
  ScreenHeader,
} from '../src/components/ui';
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
import { spacing, useTheme } from '../src/theme';
import { useT } from '../src/i18n';

const SHEET_CLOSE_MS = 350;

export default function LogSheets() {
  const t = useT();
  const colors = useTheme();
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
      title: t('logsheets.review.titlePlaceholder'),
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

  const batchTitle = batch.finished
    ? t('logsheets.batch.finished')
    : batchPaused
      ? t('logsheets.batch.paused')
      : t('logsheets.batch.reading');
  const batchMeta = [
    t('logsheets.batch.progress', { done: batch.saved + batch.failed, total: batch.total }),
    batch.check > 0 ? t('logsheets.toCheck', { count: batch.check }) : null,
    batch.failed > 0 ? t('logsheets.failedCount', { count: batch.failed }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.bgPrimary }]}
      edges={['top', 'bottom']}
    >
      <ScreenHeader
        title={t('logsheets.title')}
        titleRole="title"
        right={
          <>
            {sheets.length >= 2 && (
              <ActionButton
                size="sm"
                variant="ghost"
                label={t('logsheets.merge')}
                onPress={() => {
                  haptics.tap();
                  safePush('/log-sheet-merge');
                }}
              />
            )}
            {sheets.length > 0 ? (
              <IconButton
                icon="arrowout"
                disabled={exporting}
                accessibilityLabel={t('logsheets.exportAll')}
                onPress={handleExportAll}
              />
            ) : null}
          </>
        }
      />

      {batch.total > 0 && (
        <FadeInUpView style={styles.banner}>
          <Card>
            <Row
              icon={batch.finished ? 'check' : 'sync'}
              title={batchTitle}
              meta={batchMeta}
              onPress={handleOpenBatch}
            />
          </Card>
        </FadeInUpView>
      )}

      {sheets.length === 0 ? (
        <View style={styles.flex}>
          <EmptyState
            icon="table"
            title={t('logsheets.empty.title')}
            body={t('logsheets.empty.body')}
          />
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={styles.flex}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        >
          <Card>
            {sheets.map((sheet, index) => {
              const totals = computeLogTotals(sheet.rows);
              const checks = countFlags(sheet.rows, 'check');
              const meta = [
                `${formatLogMonth(sheet.month)} · ${t('logsheets.rows', { count: sheet.rows.length })}`,
                [
                  t('logsheets.stats', {
                    hours: formatLogNumber(totals.rhRun),
                    amount: formatLogNumber(totals.kwhRun),
                  }),
                  checks > 0 ? t('logsheets.toCheck', { count: checks }) : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
              ].join('\n');
              const row = (
                <Row
                  key={sheet.id}
                  icon="table"
                  title={sheet.title}
                  meta={meta}
                  onPress={() => handleOpen(sheet)}
                />
              );
              return index < MAX_STAGGER_ITEMS ? (
                <FadeInUpView key={sheet.id} index={index}>
                  {row}
                </FadeInUpView>
              ) : (
                row
              );
            })}
          </Card>
        </ScrollView>
      )}

      <View style={styles.footer}>
        <ActionButton icon="camera" label={t('logsheets.scan')} onPress={handleScan} />
        <View style={styles.secondaryRow}>
          <ActionButton
            flex
            variant="secondary"
            icon="image"
            label={t('logsheets.scanMany')}
            onPress={batchSource.open}
          />
          <ActionButton
            flex
            variant="secondary"
            icon="edit"
            label={t('logsheets.manual')}
            onPress={handleManual}
          />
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  banner: { paddingHorizontal: spacing.screen, marginBottom: spacing.sm },
  list: { paddingHorizontal: spacing.screen, paddingBottom: spacing.md },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.sm,
    gap: spacing.stackGap,
  },
  secondaryRow: { flexDirection: 'row', gap: spacing.stackGap },
});
