import { router } from 'expo-router';
import { t, useT } from '../src/i18n';
import { CameraScanner } from '../src/components/CameraScanner';
import { RECEIPT_MIN_TEXT } from '../src/lib/autoCapture';
import { isoDateFor } from '../src/lib/dateGroup';
import { haptics } from '../src/lib/haptics';
import { safePush } from '../src/lib/navGuard';
import { scanReceipt } from '../src/lib/receiptOcr';

const failures = () => ({
  unclear: { title: t('logsheets.scan.receipt.unclearTitle'), body: t('logsheets.scan.receipt.unclearBody') },
  'no-total': { title: t('logsheets.scan.receipt.noTotalTitle'), body: t('logsheets.scan.receipt.noTotalBody') },
  navigation: { title: t('logsheets.scan.receipt.navTitle'), body: t('logsheets.scan.receipt.navBody') },
});

export default function ScanReceipt() {
  const t = useT();
  async function handleImage(uri: string) {
    const scan = await scanReceipt(uri);
    if (!scan.ok) return failures()[scan.reason];
    const navigated = safePush({
      pathname: '/receipt-review',
      params: {
        amount: String(scan.amountPaisas ?? 0),
        amountConfident: scan.amountConfident ? '1' : '0',
        merchant: scan.merchant ?? '',
        date: scan.date ? isoDateFor(scan.date) : '',
        dateConfident: scan.dateConfident ? '1' : '0',
        category: scan.category,
        imageUri: scan.imageUri,
      },
    });
    if (!navigated) return failures().navigation;
    haptics.success();
    return true as const;
  }

  return (
    <CameraScanner
      title={t('logsheets.scan.receipt.title')}
      helperText={t('logsheets.scan.receipt.helper')}
      tips={[t('logsheets.scan.receipt.tip1'), t('logsheets.scan.receipt.tip2'), t('logsheets.scan.receipt.tip3'), t('logsheets.scan.receipt.tip4')]}
      processingText={t('logsheets.scan.receipt.processing')}
      permissionBody={t('logsheets.scan.receipt.permission')}
      fallbackFailure={failures().unclear}
      frame={{ widthRatio: 0.78, heightRatio: 0.56 }}
      onImage={handleImage}
      onManual={() => router.replace('/add-expense')}
      autoCaptureDefault={false}
      autoCaptureId="receipt"
      autoCaptureMinText={RECEIPT_MIN_TEXT}
    />
  );
}
