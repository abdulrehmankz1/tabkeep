import type { DirtyRaw } from '@nozbe/watermelondb/RawRecord';

import { SYNCED_TABLES, SyncedTable } from './tombstones';
type ChangeSet = Record<string, { created?: DirtyRaw[]; updated?: DirtyRaw[]; deleted?: string[] }>;


const COLUMNS: Record<SyncedTable, { name: string; integer?: boolean; required?: boolean }[]> = {
  expenses: [
    { name: 'amount', integer: true, required: true },
    { name: 'category', required: true },
    { name: 'note' },
    { name: 'occurred_at', integer: true, required: true },
    { name: 'source', required: true },
    { name: 'receipt_image' },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  people: [
    { name: 'name', required: true },
    { name: 'phone' },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  transactions: [
    { name: 'person_id', required: true },
    { name: 'amount', integer: true, required: true },
    { name: 'direction', required: true },
    { name: 'note' },
    { name: 'occurred_at', integer: true, required: true },
    { name: 'created_at', integer: true, required: true },
  ],
};

function toRow(table: SyncedTable, raw: DirtyRaw): DirtyRaw {
  const row: DirtyRaw = { id: raw.id };
  for (const col of COLUMNS[table]) {
    const value = raw[col.name];
    const int = col.integer && value !== undefined && value !== null ? Math.round(Number(value)) : null;
    const missing =
      value === undefined ||
      value === null ||
      (col.integer && !Number.isFinite(int)) ||
      (col.name === 'deleted_at' && (int as number) <= 0);
    if (missing) {
      row[col.name] = col.required ? (col.integer ? 0 : col.name === 'category' ? 'Other' : '') : null;
    } else {
      row[col.name] = col.integer ? int : value;
    }
  }
  return row;
}

export function mapLocalToServer(changes: ChangeSet, extraDeleted: Record<SyncedTable, string[]>) {
  const out: Record<string, { created: DirtyRaw[]; updated: DirtyRaw[]; deleted: string[] }> = {};
  for (const table of SYNCED_TABLES) {
    const c = changes[table];
    const created = (c?.created ?? []).map((r) => toRow(table, r));
    const updated = (c?.updated ?? []).map((r) => toRow(table, r));
    const live = new Set([...created, ...updated].map((r) => r.id as string));
    const deleted = Array.from(new Set([...(c?.deleted ?? []), ...extraDeleted[table]])).filter((id) => !live.has(id));
    out[table] = { created, updated, deleted };
  }
  return out;
}

export function mapServerToLocal(changes: Record<string, { created?: DirtyRaw[]; updated?: DirtyRaw[]; deleted?: string[] }> | null | undefined) {
  const out: ChangeSet = {};
  for (const table of SYNCED_TABLES) {
    const c = changes?.[table];
    out[table] = {
      created: (c?.created ?? []).map((r) => toRow(table, r)),
      updated: (c?.updated ?? []).map((r) => toRow(table, r)),
      deleted: (c?.deleted ?? []).filter((id) => typeof id === 'string'),
    };
  }
  return out;
}
