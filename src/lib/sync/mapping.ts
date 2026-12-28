import type { DirtyRaw } from '@nozbe/watermelondb/RawRecord';

import { CORE_TABLES, FINANCE_TABLES, SYNCED_TABLES, SyncedTable } from './tombstones';

type ChangeSet = Record<string, { created?: DirtyRaw[]; updated?: DirtyRaw[]; deleted?: string[] }>;
type Column = {
  name: string;
  integer?: boolean;
  boolean?: boolean;
  required?: boolean;
  fallback?: string | number | boolean;
};

const COLUMNS: Record<SyncedTable, Column[]> = {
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
  accounts: [
    { name: 'name', required: true, fallback: 'Account' },
    { name: 'kind', required: true, fallback: 'other' },
    { name: 'icon', required: true, fallback: 'wallet' },
    { name: 'color', required: true, fallback: '#A9B0A8' },
    { name: 'opening_balance', integer: true, required: true },
    { name: 'balance_start_at', integer: true, required: true },
    { name: 'is_default', boolean: true, required: true },
    { name: 'archived', boolean: true, required: true },
    { name: 'sort_order', integer: true, required: true },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  incomes: [
    { name: 'account_id', required: true },
    { name: 'amount', integer: true, required: true },
    { name: 'category', required: true, fallback: 'Other' },
    { name: 'note' },
    { name: 'occurred_at', integer: true, required: true },
    { name: 'source', required: true, fallback: 'manual' },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  goals: [
    { name: 'name', required: true, fallback: 'Goal' },
    { name: 'icon', required: true, fallback: 'tag' },
    { name: 'color', required: true, fallback: '#A9B0A8' },
    { name: 'target_amount', integer: true, required: true },
    { name: 'target_date', integer: true },
    { name: 'status', required: true, fallback: 'active' },
    { name: 'completed_at', integer: true },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  goal_entries: [
    { name: 'goal_id', required: true },
    { name: 'account_id', required: true },
    { name: 'kind', required: true, fallback: 'deposit' },
    { name: 'amount', integer: true, required: true },
    { name: 'expense_id' },
    { name: 'note' },
    { name: 'occurred_at', integer: true, required: true },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  transfers: [
    { name: 'from_account_id', required: true },
    { name: 'to_account_id', required: true },
    { name: 'amount', integer: true, required: true },
    { name: 'note' },
    { name: 'occurred_at', integer: true, required: true },
    { name: 'created_at', integer: true, required: true },
    { name: 'deleted_at', integer: true },
  ],
  expense_accounts: [
    { name: 'expense_id', required: true },
    { name: 'account_id', required: true },
    { name: 'created_at', integer: true, required: true },
  ],
};

function emptyValue(col: Column) {
  if (!col.required) return null;
  if (col.fallback !== undefined) return col.fallback;
  if (col.integer) return 0;
  if (col.boolean) return false;
  return col.name === 'category' ? 'Other' : '';
}

function toRow(table: SyncedTable, raw: DirtyRaw): DirtyRaw {
  const row: DirtyRaw = { id: raw.id };
  for (const col of COLUMNS[table]) {
    const value = raw[col.name];
    const int =
      col.integer && value !== undefined && value !== null ? Math.round(Number(value)) : null;
    const missing =
      value === undefined ||
      value === null ||
      (col.integer && !Number.isFinite(int)) ||
      (col.name === 'deleted_at' && (int as number) <= 0);
    if (col.boolean && !missing) {
      row[col.name] = value === true || value === 1 || value === 'true';
    } else if (missing || (col.required && value === '' && col.fallback !== undefined)) {
      row[col.name] = emptyValue(col);
    } else {
      row[col.name] = col.integer ? int : value;
    }
  }
  return row;
}

export type ServerChanges = Record<
  string,
  { created: DirtyRaw[]; updated: DirtyRaw[]; deleted: string[] }
>;

export function mapLocalToServer(
  changes: ChangeSet,
  extraDeleted: Partial<Record<SyncedTable, string[]>>,
  tables: readonly SyncedTable[] = SYNCED_TABLES,
): ServerChanges {
  const out: ServerChanges = {};
  for (const table of tables) {
    const c = changes[table];
    const created = (c?.created ?? []).map((r) => toRow(table, r));
    const updated = (c?.updated ?? []).map((r) => toRow(table, r));
    const live = new Set([...created, ...updated].map((r) => r.id as string));
    const deleted = Array.from(
      new Set([...(c?.deleted ?? []), ...(extraDeleted[table] ?? [])]),
    ).filter((id) => !live.has(id));
    out[table] = { created, updated, deleted };
  }
  return out;
}

export function mapServerToLocal(
  changes:
    | Record<string, { created?: DirtyRaw[]; updated?: DirtyRaw[]; deleted?: string[] }>
    | null
    | undefined,
  tables: readonly SyncedTable[] = SYNCED_TABLES,
) {
  const out: ChangeSet = {};
  for (const table of tables) {
    const c = changes?.[table];
    out[table] = {
      created: (c?.created ?? []).map((r) => toRow(table, r)),
      updated: (c?.updated ?? []).map((r) => toRow(table, r)),
      deleted: (c?.deleted ?? []).filter((id) => typeof id === 'string'),
    };
  }
  return out;
}

export function hasRows(changes: ServerChanges): boolean {
  return Object.values(changes).some(
    (c) => c.created.length + c.updated.length + c.deleted.length > 0,
  );
}

export { CORE_TABLES, FINANCE_TABLES };
