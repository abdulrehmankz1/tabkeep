import { useRef, useState } from 'react';
import { useT } from '../../i18n';
import { resolveCategory } from '../../lib/categories';
import { isoDateFor } from '../../lib/dateGroup';
import type { FinanceReport, FinanceReportLabels } from '../../lib/financeReport';
import { downloadReport, shareReport, type ReportFormat } from '../../lib/financeReportExport';
import { haptics } from '../../lib/haptics';
import { incomeCategoryLabel } from '../../lib/incomeCategories';
import { formatPdfDate } from '../../lib/pdfDate';
import { showShareError } from '../../lib/shareFile';
import { useCustomCategories } from '../../store/useCategoriesStore';
import { useDialogStore } from '../../store/useDialogStore';
import { useSnackbarStore } from '../../store/useSnackbarStore';

type ExportAction = 'download' | 'share';

export function useReportExport(report: FinanceReport, format: ReportFormat) {
  const t = useT();
  const customs = useCustomCategories();
  const busy = useRef(false);
  const [working, setWorking] = useState<ExportAction | null>(null);

  function labels(): FinanceReportLabels {
    return {
      generatedOn: formatPdfDate(isoDateFor(new Date())),
      expenseCategory: (name) =>
        name ? resolveCategory(name, customs, true, 'en').label : 'Uncategorised',
      incomeCategory: (name) => incomeCategoryLabel(name, 'en'),
    };
  }

  async function run(action: ExportAction, task: () => Promise<void>, onError: (e: unknown) => void) {
    if (busy.current) return;
    busy.current = true;
    haptics.tap();
    setWorking(action);
    try {
      await task();
    } catch (error) {
      onError(error);
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  const share = () =>
    run('share', () => shareReport(report, format, labels(), t('export.title')), showShareError);

  const download = () =>
    run(
      'download',
      async () => {
        if ((await downloadReport(report, format, labels())) !== 'saved') return;
        haptics.success();
        useSnackbarStore.getState().show({ message: t('export.saved.message') });
      },
      (error) => {
        console.error('[export] download failed', error);
        useDialogStore.getState().show({
          title: t('export.failed'),
          message: t('export.failedMsg'),
          confirmText: t('common.gotIt'),
          onConfirm: () => {},
        });
      },
    );

  return { working, share, download };
}
