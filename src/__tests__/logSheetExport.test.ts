import { emptyLogRow, LogSheet } from '../lib/logSheet';
import {
  buildAllLogSheetsCsv,
  buildLogSheetCsv,
  csvFileBaseName,
  folderLabel,
  formatCsvNumber,
  uniqueFileName,
} from '../lib/logSheetExport';

const sheet: LogSheet = {
  id: 's1',
  title: 'Gen A',
  month: '2026-03',
  createdAt: 0,
  updatedAt: 0,
  rows: [
    { ...emptyLogRow('2026-03-05'), rhPresent: 44525.92, kwhPresent: 4460.5, diesel: 0.1, remarks: 'oil, "top up"' },
  ],
};

describe('logSheetExport', () => {
  it('keeps stored numbers exactly', () => {
    expect(formatCsvNumber(44525.92)).toBe('44525.92');
    expect(formatCsvNumber(4460.5)).toBe('4460.5');
    expect(formatCsvNumber(0.1)).toBe('0.1');
    expect(formatCsvNumber(1.2345)).toBe('1.2345');
    expect(formatCsvNumber(1.5e-7)).toBe('0.00000015');
    expect(formatCsvNumber(null)).toBe('');
  });

  it('builds an Excel-friendly CSV with BOM, labels and dd-mm-yy dates', () => {
    const csv = buildLogSheetCsv(sheet);
    expect(csv.startsWith('﻿Date,Present R/H,')).toBe(true);
    expect(csv).toContain('\r\n05-03-26,44525.92,,,4460.5,,,0.1,,,"oil, ""top up"""\r\n');
  });

  it('prefixes sheet and month columns when exporting all', () => {
    const lines = buildAllLogSheetsCsv([sheet]).split('\r\n');
    expect(lines[0]).toBe('﻿Sheet,Month,Date,Present R/H,Previous R/H,Difference,Present amount,Previous amount,Difference,Benefit,Maintenance,Cost,Remarks');
    expect(lines[1].startsWith('Gen A,March 2026,05-03-26,')).toBe(true);
  });

  it('builds safe, unique file names and folder labels', () => {
    expect(csvFileBaseName('Gen A / North', '2026-03')).toBe('gen-a-north-2026-03');
    expect(uniqueFileName('a', new Set(['a.csv', 'a (2).csv']))).toBe('a (3).csv');
    expect(folderLabel('content://com.android.externalstorage.documents/tree/primary%3ADownload%2FLogs')).toBe('Download/Logs');
    expect(folderLabel('content://com.android.externalstorage.documents/tree/primary%3A')).toBe('Internal storage');
  });
});
