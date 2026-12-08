import { useState } from 'react';
import { t, useT } from '../src/i18n';
import { CameraScanner } from '../src/components/CameraScanner';
import { LOG_SHEET_MIN_TEXT } from '../src/lib/autoCapture';
import { safeReplace } from '../src/lib/navGuard';
import { useBatchScanStore } from '../src/store/useBatchScanStore';

const copyFailed = () => ({ title: t('logsheets.scan.batch.failedTitle'), body: t('logsheets.scan.batch.failedBody') });

export default function ScanLogSheetBatch() {
  const t = useT();
  const addImages = useBatchScanStore((s) => s.addImages);
  const [shots, setShots] = useState<string[]>([]);

  async function handleImage(uri: string) {
    if (addImages([uri]) === 0) return copyFailed();
    setShots((prev) => [...prev, uri]);
    return true as const;
  }

  function finish() {
    safeReplace('/log-sheet-batch');
  }

  return (
    <CameraScanner
      title={shots.length ? t('logsheets.scan.batch.added', { count: shots.length }) : t('logsheets.scanMany')}
      helperText={t('logsheets.scan.batch.helper')}
      tips={[t('logsheets.scan.batch.tip1'), t('logsheets.scan.batch.tip2'), t('logsheets.scan.sheet.tip1'), t('logsheets.scan.sheet.tip2')]}
      processingText={t('logsheets.scan.batch.processing')}
      permissionBody={t('logsheets.scan.batch.permission')}
      fallbackFailure={copyFailed()}
      frame={{ widthRatio: 0.92, heightRatio: 0.62 }}
      onImage={handleImage}
      onManual={finish}
      batch={{ count: shots.length, lastUri: shots[shots.length - 1], onDone: finish }}
      autoCaptureDefault
      autoCaptureId="log-sheet-batch"
      autoCaptureMinText={LOG_SHEET_MIN_TEXT}
    />
  );
}
