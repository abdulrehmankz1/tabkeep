import { router, useLocalSearchParams } from 'expo-router';
import { CameraScanner } from '../src/components/CameraScanner';
import { LOG_SHEET_MIN_TEXT } from '../src/lib/autoCapture';
import { haptics } from '../src/lib/haptics';
import { emptyLogRow } from '../src/lib/logSheet';
import { extraColumnsFor } from '../src/lib/logSheetColumns';
import { appendScannedRows } from '../src/lib/logSheetMerge';
import { scanLogSheet } from '../src/lib/logSheetOcr';
import { safeReplace, safeBack } from '../src/lib/navGuard';
import { getDefaultLogColumns } from '../src/store/useLogColumnsStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { t, useT } from '../src/i18n';

const failures = () => ({
  unclear: { title: t('logsheets.scan.sheet.unclearTitle'), body: t('logsheets.scan.sheet.unclearBody') },
  'no-table': { title: t('logsheets.scan.sheet.noTableTitle'), body: t('logsheets.scan.sheet.noTableBody') },
  'ai-busy': { title: t('logsheets.scan.sheet.busyTitle'), body: t('logsheets.scan.sheet.busyBody'), retryable: true },
  offline: { title: t('logsheets.scan.sheet.offlineTitle'), body: t('logsheets.scan.sheet.offlineBody'), retryable: true },
});

export default function ScanLogSheet() {
  const t = useT();
  const setDraft = useLogSheetsStore((s) => s.setDraft);
  const { mode, sheetId } = useLocalSearchParams<{ mode?: string; sheetId?: string }>();
  const appending = mode === 'append' && !!useLogSheetsStore.getState().draft;

  // Back to the review screen; from the detail screen it isn't on the stack yet.
  function returnToReview(): boolean {
    if (sheetId || !router.canGoBack()) return safeReplace('/log-sheet-review');
    safeBack();
    return true;
  }

  async function handleImage(uri: string, setProgress: (text: string) => void) {
    const base = appending ? useLogSheetsStore.getState().draft : null;
    const columns = base ? base.columns : getDefaultLogColumns();
    const scan = await scanLogSheet(uri, setProgress, { extraColumns: extraColumnsFor(columns) });
    if (!scan.ok) return failures()[scan.reason];
    haptics.success();
    if (base) {
      const current = useLogSheetsStore.getState().draft ?? base;
      const merged = appendScannedRows(current.rows, scan.draft.rows);
      setDraft({
        ...current,
        month: current.month ?? scan.draft.month,
        imageUri: current.imageUri ?? scan.draft.imageUri,
        rows: merged.rows,
      });
      useLogSheetsStore.getState().setLastAppend({
        firstRowId: merged.firstAddedId,
        added: merged.added,
        duplicates: merged.duplicates,
      });
      if (!returnToReview()) return failures().unclear;
      return true as const;
    }
    setDraft({ ...scan.draft, columns: scan.draft.columns ?? columns });
    if (!safeReplace('/log-sheet-review')) return failures().unclear;
    return true as const;
  }

  function handleManual() {
    if (appending) {
      returnToReview();
      return;
    }
    setDraft({
      title: t('logsheets.review.titlePlaceholder'),
      month: new Date().toISOString().slice(0, 7),
      rows: [emptyLogRow()],
      columns: getDefaultLogColumns(),
    });
    router.replace('/log-sheet-review');
  }

  return (
    <CameraScanner
      title={appending ? t('logsheets.scan.sheet.nextPage') : t('logsheets.scan')}
      helperText={
        appending
          ? t('logsheets.scan.sheet.helperAppend')
          : t('logsheets.scan.sheet.helper')
      }
      tips={[
        t('logsheets.scan.sheet.tip1'),
        t('logsheets.scan.sheet.tip2'),
        t('logsheets.scan.sheet.tip3'),
        t('logsheets.scan.sheet.tip4'),
      ]}
      processingText={t('logsheets.scan.sheet.processing')}
      permissionBody={t('logsheets.scan.sheet.permission')}
      fallbackFailure={failures().unclear}
      frame={{ widthRatio: 0.92, heightRatio: 0.62 }}
      onImage={handleImage}
      onManual={handleManual}
      autoCaptureDefault
      autoCaptureId="log-sheet"
      autoCaptureMinText={LOG_SHEET_MIN_TEXT}
    />
  );
}
