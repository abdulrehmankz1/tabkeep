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

export default appSchema({
  version: 3,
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
  ],
});
