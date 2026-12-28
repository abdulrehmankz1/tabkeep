import { appSchema, tableSchema } from '@nozbe/watermelondb';

import type { ColumnSchema } from '@nozbe/watermelondb/Schema';

// Columns as created in v2; later versions add to the table via migrations, never by editing this list.
export const logSheetsV2Columns: ColumnSchema[] = [
  { name: 'title', type: 'string' },
  { name: 'month', type: 'string', isOptional: true }, // yyyy-mm
  { name: 'rows_json', type: 'string' }, // serialized LogRow[]
  { name: 'image_uri', type: 'string', isOptional: true },
  { name: 'created_at', type: 'number' },
  { name: 'updated_at', type: 'number' },
];

export const logSheetsV3Columns: ColumnSchema[] = [
  { name: 'columns_json', type: 'string', isOptional: true }, // serialized LogColumnConfig
];

export const logSheetsTable = tableSchema({
  name: 'log_sheets',
  columns: [...logSheetsV2Columns, ...logSheetsV3Columns],
});

export const accountsTable = tableSchema({
  name: 'accounts',
  columns: [
    { name: 'name', type: 'string' },
    { name: 'kind', type: 'string' },
    { name: 'icon', type: 'string' },
    { name: 'color', type: 'string' },
    { name: 'opening_balance', type: 'number' },
    { name: 'balance_start_at', type: 'number' },
    { name: 'is_default', type: 'boolean' },
    { name: 'archived', type: 'boolean' },
    { name: 'sort_order', type: 'number' },
    { name: 'created_at', type: 'number' },
    { name: 'deleted_at', type: 'number', isOptional: true },
  ],
});

export const incomesTable = tableSchema({
  name: 'incomes',
  columns: [
    { name: 'account_id', type: 'string', isIndexed: true },
    { name: 'amount', type: 'number' },
    { name: 'category', type: 'string' },
    { name: 'note', type: 'string', isOptional: true },
    { name: 'occurred_at', type: 'number' },
    { name: 'source', type: 'string' },
    { name: 'created_at', type: 'number' },
    { name: 'deleted_at', type: 'number', isOptional: true },
  ],
});

export const goalsTable = tableSchema({
  name: 'goals',
  columns: [
    { name: 'name', type: 'string' },
    { name: 'icon', type: 'string' },
    { name: 'color', type: 'string' },
    { name: 'target_amount', type: 'number' },
    { name: 'target_date', type: 'number', isOptional: true },
    { name: 'status', type: 'string' },
    { name: 'completed_at', type: 'number', isOptional: true },
    { name: 'created_at', type: 'number' },
    { name: 'deleted_at', type: 'number', isOptional: true },
  ],
});

export const goalEntriesTable = tableSchema({
  name: 'goal_entries',
  columns: [
    { name: 'goal_id', type: 'string', isIndexed: true },
    { name: 'account_id', type: 'string', isIndexed: true },
    { name: 'kind', type: 'string' },
    { name: 'amount', type: 'number' },
    { name: 'expense_id', type: 'string', isOptional: true },
    { name: 'note', type: 'string', isOptional: true },
    { name: 'occurred_at', type: 'number' },
    { name: 'created_at', type: 'number' },
    { name: 'deleted_at', type: 'number', isOptional: true },
  ],
});

export const transfersTable = tableSchema({
  name: 'transfers',
  columns: [
    { name: 'from_account_id', type: 'string', isIndexed: true },
    { name: 'to_account_id', type: 'string', isIndexed: true },
    { name: 'amount', type: 'number' },
    { name: 'note', type: 'string', isOptional: true },
    { name: 'occurred_at', type: 'number' },
    { name: 'created_at', type: 'number' },
    { name: 'deleted_at', type: 'number', isOptional: true },
  ],
});

export const expenseAccountsTable = tableSchema({
  name: 'expense_accounts',
  columns: [
    { name: 'expense_id', type: 'string', isIndexed: true },
    { name: 'account_id', type: 'string', isIndexed: true },
    { name: 'created_at', type: 'number' },
  ],
});

export const V4_TABLES = [
  accountsTable,
  incomesTable,
  goalsTable,
  goalEntriesTable,
  transfersTable,
  expenseAccountsTable,
];

export default appSchema({
  version: 4,
  tables: [
    tableSchema({
      name: 'expenses',
      columns: [
        { name: 'amount', type: 'number' }, // integer paisas
        { name: 'category', type: 'string' }, // matches CATEGORY_META keys
        { name: 'note', type: 'string', isOptional: true },
        { name: 'occurred_at', type: 'number' },
        { name: 'source', type: 'string' }, // 'manual' | 'ocr'
        { name: 'receipt_image', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'deleted_at', type: 'number', isOptional: true },
      ],
    }),
    tableSchema({
      name: 'people',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'phone', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'deleted_at', type: 'number', isOptional: true },
      ],
    }),
    tableSchema({
      name: 'transactions',
      columns: [
        { name: 'person_id', type: 'string', isIndexed: true },
        { name: 'amount', type: 'number' }, // integer paisas
        { name: 'direction', type: 'string' }, // 'gave' | 'received'
        { name: 'note', type: 'string', isOptional: true },
        { name: 'occurred_at', type: 'number' },
        { name: 'created_at', type: 'number' },
      ],
    }),
    logSheetsTable,
    ...V4_TABLES,
  ],
});
