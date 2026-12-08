import { Model, Q } from '@nozbe/watermelondb';
import type { LogRow, LogSheet } from '../../lib/logSheet';
import { normalizeColumns } from '../../lib/logSheetColumns';
import { database } from '../index';
import LogSheetRecord from '../models/LogSheetRecord';

export type RawLogSheetRecord = LogSheet;

const logSheets = () => database.get<LogSheetRecord>('log_sheets');

function parseRows(json: string): LogRow[] {
  try {
    const rows = JSON.parse(json);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function parseColumns(json: string | null) {
  if (!json) return undefined;
  try {
    return normalizeColumns(JSON.parse(json));
  } catch {
    return undefined;
  }
}

function toSheet(record: LogSheetRecord): LogSheet {
  return {
    id: record.id,
    title: record.title,
    month: record.month,
    rows: parseRows(record.rowsJson),
    imageUri: record.imageUri,
    columns: parseColumns(record.columnsJson),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function assign(record: LogSheetRecord, sheet: LogSheet) {
  record.title = sheet.title;
  record.month = sheet.month ?? null;
  record.rowsJson = JSON.stringify(sheet.rows ?? []);
  record.imageUri = sheet.imageUri;
  record.columnsJson = sheet.columns ? JSON.stringify(sheet.columns) : null;
  record.createdAt = sheet.createdAt;
  record.updatedAt = sheet.updatedAt;
}

function prepareCreateWithId(sheet: LogSheet) {
  return logSheets().prepareCreate((r) => {
    r._raw.id = sheet.id;
    assign(r, sheet);
  });
}

export async function fetchAllLogSheets(): Promise<LogSheet[]> {
  const records = await logSheets().query(Q.sortBy('created_at', Q.desc)).fetch();
  return records.map(toSheet);
}

export async function countLogSheets(): Promise<number> {
  return logSheets().query().fetchCount();
}

export async function upsertLogSheet(sheet: LogSheet): Promise<void> {
  const [existing] = await logSheets().query(Q.where('id', sheet.id)).fetch();
  await database.write(async () => {
    if (existing) {
      await existing.update((r) => assign(r, sheet));
    } else {
      await database.batch(prepareCreateWithId(sheet));
    }
  });
}

export async function deleteLogSheet(id: string): Promise<void> {
  const [existing] = await logSheets().query(Q.where('id', id)).fetch();
  if (!existing) return;
  await database.write(async () => {
    await existing.destroyPermanently();
  });
}

// Inserts sheets whose ids aren't stored yet; used for the one-time AsyncStorage import.
export async function insertMissingLogSheets(sheets: LogSheet[]): Promise<void> {
  if (sheets.length === 0) return;
  const existing = await logSheets().query(Q.where('id', Q.oneOf(sheets.map((s) => s.id)))).fetch();
  const known = new Set(existing.map((r) => r.id));
  const fresh = sheets.filter((s) => !known.has(s.id));
  if (fresh.length === 0) return;
  await database.write(async () => {
    await database.batch(...fresh.map(prepareCreateWithId));
  });
}

export async function fetchAllLogSheetsRaw(): Promise<RawLogSheetRecord[]> {
  return fetchAllLogSheets();
}

// Prepared ops that wipe and recreate all log sheets; run inside a database.write via database.batch.
export async function prepareReplaceAllLogSheets(sheets: RawLogSheetRecord[]): Promise<Model[]> {
  const existing = await logSheets().query().fetch();
  return [...existing.map((r) => r.prepareDestroyPermanently()), ...sheets.map(prepareCreateWithId)];
}

export async function replaceAllLogSheets(sheets: RawLogSheetRecord[]): Promise<void> {
  await database.write(async () => {
    await database.batch(await prepareReplaceAllLogSheets(sheets));
  });
}
