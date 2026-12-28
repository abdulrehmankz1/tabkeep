import { File, Paths } from 'expo-file-system';
import { CSV_BOM } from './csvExport';
import type { FinanceReport, FinanceReportLabels } from './financeReport';
import { financeReportToCsv } from './financeReportCsv';
import { buildFinanceReportHtml } from './financeReportPdf';
import { createPdfFile, saveFileToDevice, shareFile } from './shareFile';

export type ReportFormat = 'pdf' | 'csv';

interface ReportWriter {
  mimeType: string;
  UTI: string;
  write: (report: FinanceReport, labels: FinanceReportLabels, fileName: string) => Promise<string>;
}

const WRITERS: Record<ReportFormat, ReportWriter> = {
  pdf: {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    write: (report, labels, fileName) =>
      createPdfFile(buildFinanceReportHtml(report, labels), fileName),
  },
  csv: {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    write: async (report, labels, fileName) => {
      const file = new File(Paths.cache, fileName);
      file.create({ overwrite: true });
      file.write(CSV_BOM + financeReportToCsv(report, labels));
      return file.uri;
    },
  },
};

export function reportFileName({ range }: FinanceReport, format: ReportFormat): string {
  return `TabKeep-Report-${range.from}-to-${range.to}.${format}`;
}

export async function shareReport(
  report: FinanceReport,
  format: ReportFormat,
  labels: FinanceReportLabels,
  dialogTitle: string,
): Promise<void> {
  const { mimeType, UTI, write } = WRITERS[format];
  const uri = await write(report, labels, reportFileName(report, format));
  await shareFile(uri, mimeType, UTI, dialogTitle);
}

export async function downloadReport(
  report: FinanceReport,
  format: ReportFormat,
  labels: FinanceReportLabels,
): Promise<'saved' | 'canceled'> {
  const { mimeType, write } = WRITERS[format];
  const fileName = reportFileName(report, format);
  const uri = await write(report, labels, fileName);
  return saveFileToDevice(uri, fileName, mimeType);
}
