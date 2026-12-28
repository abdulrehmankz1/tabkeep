import {
  createTable,
  schemaMigrations,
  unsafeExecuteSql,
} from '@nozbe/watermelondb/Schema/migrations';
import { logSheetsTable, logSheetsV2Columns, V4_TABLES } from './schema';

const V2_COLUMNS =
  '"id", "_changed", "_status", "title", "month", "rows_json", "image_uri", "created_at", "updated_at"';

export const rebuildLogSheetsV3Sql = [
  `create table if not exists "log_sheets" (${V2_COLUMNS.replace('"id"', '"id" primary key')});`,
  `create table "log_sheets_v3" (${V2_COLUMNS.replace('"id"', '"id" primary key')}, "columns_json");`,
  `insert into "log_sheets_v3" (${V2_COLUMNS}) select ${V2_COLUMNS} from "log_sheets";`,
  'drop table "log_sheets";',
  'alter table "log_sheets_v3" rename to "log_sheets";',
  'create index if not exists "log_sheets__status" on "log_sheets" ("_status");',
].join('');

// Each schema version bump needs a step here so existing installs upgrade in place.
export default schemaMigrations({
  migrations: [
    {
      toVersion: 4,
      steps: V4_TABLES.map((table) =>
        createTable({ name: table.name, columns: table.columnArray }),
      ),
    },
    {
      toVersion: 3,
      steps: [unsafeExecuteSql(rebuildLogSheetsV3Sql)],
    },
    {
      toVersion: 2,
      steps: [createTable({ name: logSheetsTable.name, columns: logSheetsV2Columns })],
    },
  ],
});
