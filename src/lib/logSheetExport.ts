import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { useDialogStore } from '../store/useDialogStore';
import { haptics } from './haptics';
import { formatLogDate, formatLogMonth, LogRow, LogSheet } from './logSheet';
import { isNumericBuiltIn, mergeColumnConfigs, ResolvedColumn, visibleColumns } from './logSheetColumns';
import { logSheetsToWorkbook, logSheetToWorkbook } from './logSheetExcel';
import { XLSX_MIME } from './xlsxWriter';
import { t } from '../i18n';

const DIR_KEY = 'logSheets.exportDirUri';
const BOM = '﻿';

export interface ExportFile {
  ext: 'csv' | 'xlsx';
  mime: string;
  uti: string;
  data: string | Uint8Array;
}

const csvFile = (csv: string): ExportFile => ({ ext: 'csv', mime: 'text/csv', uti: 'public.comma-separated-values-text', data: csv });
const xlsxFile = (bytes: Uint8Array): ExportFile => ({ ext: 'xlsx', mime: XLSX_MIME, uti: 'org.openxmlformats.spreadsheetml.sheet', data: bytes });

export type DownloadResult = { kind: 'saved'; folder: string; fileName: string } | { kind: 'shared' } | { kind: 'cancelled' };

// Plain decimal string of the stored value, never rounded or in exponent form.
export function formatCsvNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  const text = String(value);
  const exp = /e([+-]\d+)$/i.exec(text);
  if (!exp) return text;
  const power = Number(exp[1]);
  if (power > 0) return text;
  const mantissaDecimals = (text.split(/e/i)[0].split('.')[1] ?? '').length;
  return value.toFixed(Math.min(100, mantissaDecimals - power)).replace(/\.?0+$/, '');
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function safeCsvText(text: string): string {
  if (/^[=@\t\r]/.test(text) || (/^[+-]./.test(text) && !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text))) return `'${text}`;
  return text;
}

function cellValue(row: LogRow, column: ResolvedColumn): string {
  const key = column.key;
  if (key === 'date') return row.date ? formatLogDate(row.date) : '';
  if (key === 'remarks') return safeCsvText(row.remarks);
  if (isNumericBuiltIn(key)) return formatCsvNumber(row[key]);
  const value = row.extra?.[key];
  if (typeof value === 'number') return formatCsvNumber(value);
  return typeof value === 'string' ? safeCsvText(value) : '';
}

const rowCells = (row: LogRow, columns: ResolvedColumn[]) => columns.map((c) => cellValue(row, c));

function toCsv(lines: string[][]): string {
  return BOM + lines.map((line) => line.map(csvField).join(',')).join('\r\n') + '\r\n';
}

export function buildLogSheetCsv(sheet: LogSheet): string {
  const columns = visibleColumns(sheet.columns);
  return toCsv([columns.map((c) => c.label), ...sheet.rows.map((r) => rowCells(r, columns))]);
}

// Sheets can have different columns; the export uses their union so no visible value is lost.
export function buildAllLogSheetsCsv(sheets: LogSheet[]): string {
  const columns = visibleColumns(mergeColumnConfigs(sheets.map((s) => s.columns)));
  const header = ['Sheet', 'Month', ...columns.map((c) => c.label)];
  const lines = sheets.flatMap((s) =>
    s.rows.map((r) => [safeCsvText(s.title), s.month ? formatLogMonth(s.month) : '', ...rowCells(r, columns)]),
  );
  return toCsv([header, ...lines]);
}

export function csvFileBaseName(...parts: (string | null | undefined)[]): string {
  const name = parts
    .filter(Boolean)
    .join('-')
    .replace(/[^a-z0-9-]+/gi, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return name || 'log-sheet';
}

export const logSheetFileBase = (sheet: LogSheet) => csvFileBaseName(sheet.title, sheet.month);
export const allLogSheetsFileBase = () => csvFileBaseName('log-sheets', new Date().toISOString().slice(0, 10));

export function uniqueFileName(base: string, existing: Set<string>, ext = 'csv'): string {
  let name = `${base}.${ext}`;
  for (let i = 2; existing.has(name); i++) name = `${base} (${i}).${ext}`;
  return name;
}

// Human folder name from a SAF tree URI, e.g. ".../tree/primary%3ADownload" -> "Download".
export function folderLabel(uri: string): string {
  const tree = decodeURIComponent(uri.split('/tree/')[1]?.split('/')[0] ?? '');
  const path = tree.includes(':') ? tree.slice(tree.indexOf(':') + 1) : tree;
  return path || 'Internal storage';
}

async function readDirUri(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(DIR_KEY);
  } catch {
    return null;
  }
}

async function writeDirUri(uri: string | null): Promise<void> {
  try {
    if (uri) await AsyncStorage.setItem(DIR_KEY, uri);
    else await AsyncStorage.removeItem(DIR_KEY);
  } catch {}
}

const isCancel = (e: unknown) => /cancel/i.test(String((e as { code?: string })?.code ?? '') + String((e as Error)?.message ?? ''));

function writeToDirectory(dir: Directory, base: string, out: ExportFile): string {
  let existing = new Set<string>();
  try {
    existing = new Set(dir.list().map((entry) => entry.name));
  } catch {}
  const fileName = uniqueFileName(base, existing, out.ext);
  const file = dir.createFile(fileName, out.mime);
  file.write(out.data);
  return file.name || fileName;
}

async function shareFile(base: string, out: ExportFile): Promise<void> {
  const file = new File(Paths.cache, `${base}.${out.ext}`);
  file.create({ overwrite: true });
  file.write(out.data);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(file.uri, { mimeType: out.mime, UTI: out.uti });
}

// Android: saves into a remembered SAF folder (asks once, re-asks if access is lost). Elsewhere: share sheet.
export async function downloadFile(base: string, out: ExportFile): Promise<DownloadResult> {
  if (Platform.OS !== 'android' || typeof Directory.pickDirectoryAsync !== 'function') {
    await shareFile(base, out);
    return { kind: 'shared' };
  }
  const saved = await readDirUri();
  if (saved) {
    try {
      const fileName = writeToDirectory(new Directory(saved), base, out);
      return { kind: 'saved', folder: folderLabel(saved), fileName };
    } catch {
      await writeDirUri(null);
    }
  }
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (isCancel(e)) return { kind: 'cancelled' };
    throw e;
  }
  const fileName = writeToDirectory(dir, base, out);
  await writeDirUri(dir.uri);
  return { kind: 'saved', folder: folderLabel(dir.uri), fileName };
}

export const downloadCsv = (base: string, csv: string) => downloadFile(base, csvFile(csv));
export const downloadLogSheetCsv = (sheet: LogSheet) => downloadCsv(logSheetFileBase(sheet), buildLogSheetCsv(sheet));
export const downloadAllLogSheetsCsv = (sheets: LogSheet[]) => downloadCsv(allLogSheetsFileBase(), buildAllLogSheetsCsv(sheets));
export const shareLogSheetCsv = (sheet: LogSheet) => shareFile(logSheetFileBase(sheet), csvFile(buildLogSheetCsv(sheet)));
export const downloadLogSheetExcel = (sheet: LogSheet) => downloadFile(logSheetFileBase(sheet), xlsxFile(logSheetToWorkbook(sheet)));
export const downloadAllLogSheetsExcel = (sheets: LogSheet[]) =>
  downloadFile(allLogSheetsFileBase(), xlsxFile(logSheetsToWorkbook(sheets)));

// Runs a download and reports the outcome through the app dialog.
export async function runDownload(task: () => Promise<DownloadResult>, kind: 'CSV' | 'Excel' = 'CSV'): Promise<void> {
  const dialog = useDialogStore.getState();
  try {
    const result = await task();
    if (result.kind === 'cancelled') return;
    haptics.success();
    if (result.kind === 'saved') {
      dialog.show({ title: t('logsheets.savedTo', { folder: result.folder }), message: result.fileName, confirmText: t('common.ok'), onConfirm: () => {} });
    }
  } catch {
    dialog.show({
      title: t('logsheets.downloadFailed'),
      message: t('logsheets.downloadFailedMsg', { kind }),
      confirmText: t('common.gotIt'),
      onConfirm: () => {},
    });
  }
}
