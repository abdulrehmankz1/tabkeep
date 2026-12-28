import migrations, { rebuildLogSheetsV3Sql } from '../db/migrations';
import schema, { logSheetsV2Columns, logSheetsV3Columns } from '../db/schema';
import { BackupPayload, logSheetsForRestore } from '../lib/backupPayload';
import { COLUMN_LABELS, emptyLogRow, LOG_FIELDS, LogSheet } from '../lib/logSheet';
import {
  addCustomColumn,
  allColumns,
  customNumberTotals,
  DEFAULT_COLUMNS,
  extraColumnsFor,
  labelFor,
  LogColumnConfig,
  mergeColumnConfigs,
  moveColumn,
  normalizeColumns,
  normalizeExtra,
  pruneRowExtras,
  removeCustomColumn,
  renameColumn,
  setColumnHidden,
  visibleColumns,
} from '../lib/logSheetColumns';
import { buildAllLogSheetsCsv, buildLogSheetCsv } from '../lib/logSheetExport';

const keys = (config?: LogColumnConfig) => visibleColumns(config).map((c) => c.key);

describe('logSheetColumns helpers', () => {
  it('defaults to the built-in columns and user labels in order', () => {
    expect(keys(DEFAULT_COLUMNS)).toEqual([...LOG_FIELDS]);
    expect(visibleColumns(undefined).map((c) => c.label)).toEqual(LOG_FIELDS.map((f) => COLUMN_LABELS[f]));
    expect(labelFor(undefined, 'diesel')).toBe('Benefit');
  });

  it('renames built-ins while keeping their role, falling back to the default when blank', () => {
    let config = renameColumn(DEFAULT_COLUMNS, 'rhPresent', 'Hours now');
    const col = allColumns(config).find((c) => c.key === 'rhPresent')!;
    expect(col).toMatchObject({ label: 'Hours now', renamed: true, kind: 'number', builtIn: true });
    config = renameColumn(config, 'rhPresent', '  ');
    expect(labelFor(config, 'rhPresent')).toBe('Present R/H');
    expect(allColumns(renameColumn(DEFAULT_COLUMNS, 'rhDiff', 'Run')).find((c) => c.key === 'rhDiff')?.derived).toBe(true);
  });

  it('hides built-ins but never the date', () => {
    const config = setColumnHidden(setColumnHidden(DEFAULT_COLUMNS, 'cost', true), 'date', true);
    expect(keys(config)).not.toContain('cost');
    expect(keys(config)[0]).toBe('date');
    expect(allColumns(config).find((c) => c.key === 'cost')?.hidden).toBe(true);
  });

  it('adds, reorders and removes custom columns', () => {
    let config = addCustomColumn(DEFAULT_COLUMNS, ' Oil level ', 'number');
    const id = config.custom[0].id;
    expect(config.custom[0]).toMatchObject({ label: 'Oil level', kind: 'number' });
    expect(keys(config).at(-1)).toBe(id);
    expect(extraColumnsFor(config)).toEqual([{ id, label: 'Oil level', kind: 'number' }]);

    config = moveColumn(config, id, -1);
    expect(keys(config).slice(-2)).toEqual([id, 'remarks']);
    expect(moveColumn(config, 'rhPresent', -1)).toBe(config); // date stays pinned first

    config = removeCustomColumn(config, id);
    expect(keys(config)).toEqual([...LOG_FIELDS]);
  });

  it('keeps new built-ins and custom columns missing from a saved order', () => {
    const config: LogColumnConfig = {
      builtIn: {},
      order: ['remarks', 'unknown', 'cost'],
      custom: [{ id: 'c_x', label: 'X', kind: 'text' }],
    };
    const k = keys(config);
    expect(k.slice(0, 3)).toEqual(['date', 'remarks', 'cost']);
    expect(k).toHaveLength(LOG_FIELDS.length + 1);
    expect(k.at(-1)).toBe('c_x');
  });

  it('prunes values of deleted custom columns and sums number columns', () => {
    const config: LogColumnConfig = {
      builtIn: {},
      custom: [
        { id: 'c_a', label: 'Oil', kind: 'number' },
        { id: 'c_b', label: 'By', kind: 'text' },
      ],
    };
    const rows = [
      { ...emptyLogRow(), extra: { c_a: 1.1, c_b: 'Ali', c_gone: 5 } },
      { ...emptyLogRow(), extra: { c_a: 2.2 } },
      emptyLogRow(),
    ];
    const pruned = pruneRowExtras(rows, config);
    expect(pruned[0].extra).toEqual({ c_a: 1.1, c_b: 'Ali' });
    expect(pruned[1]).toBe(rows[1]);
    expect(customNumberTotals(rows, config)).toEqual([{ id: 'c_a', label: 'Oil', total: 3.3 }]);
  });

  it('normalizes untrusted configs and extras', () => {
    expect(normalizeColumns(null)).toBeUndefined();
    expect(
      normalizeColumns({
        builtIn: { date: { hidden: true, label: 'Day' }, bogus: { label: 'x' }, cost: { label: '' } },
        custom: [{ id: 'c_1', label: 'A', kind: 'weird' }, { id: 'c_1' }, { id: 'rhPresent', label: 'clash' }, 'nope'],
        order: ['cost', 3],
      }),
    ).toEqual({
      builtIn: { date: { label: 'Day' }, cost: {} },
      custom: [{ id: 'c_1', label: 'A', kind: 'number' }],
      order: ['cost'],
    });
    expect(normalizeExtra({ a: 1, b: 'x', c: null, d: NaN, e: {} })).toEqual({ a: 1, b: 'x', c: null });
    expect(normalizeExtra([1])).toBeUndefined();
  });

  it('merges configs so a combined export keeps every visible column', () => {
    const a: LogColumnConfig = { builtIn: { cost: { hidden: true } }, custom: [{ id: 'c_a', label: 'A', kind: 'number' }] };
    const b: LogColumnConfig = { builtIn: {}, custom: [{ id: 'c_b', label: 'B', kind: 'text' }] };
    const merged = mergeColumnConfigs([a, b]);
    expect(keys(merged)).toContain('cost');
    expect(merged.custom.map((c) => c.id)).toEqual(['c_a', 'c_b']);
  });
});

describe('schema v3 migration', () => {
  it('rebuilds log_sheets with columns_json from any prior v2 layout', () => {
    expect(schema.version).toBeGreaterThanOrEqual(3);
    expect(logSheetsV3Columns).toEqual([{ name: 'columns_json', type: 'string', isOptional: true }]);
    expect(schema.tables.log_sheets.columns.columns_json).toMatchObject({ type: 'string', isOptional: true });

    const v3 = migrations.sortedMigrations.find((m) => m.toVersion === 3)!;
    expect(v3.steps).toEqual([{ type: 'sql', sql: rebuildLogSheetsV3Sql }]);
    expect(rebuildLogSheetsV3Sql).toContain('create table if not exists "log_sheets"');
    const rebuilt = rebuildLogSheetsV3Sql.match(/create table "log_sheets_v3" \(([^)]*)\)/)![1];
    expect(rebuilt.split(',').map((c) => c.trim().replace(/"| primary key/g, ''))).toEqual([
      'id',
      '_changed',
      '_status',
      ...logSheetsV2Columns.map((c) => c.name),
      'columns_json',
    ]);
    // v2 must create the table with its original columns, or a v1→v3 upgrade adds columns_json twice.
    const v2 = migrations.sortedMigrations.find((m) => m.toVersion === 2)!;
    const created = (v2.steps[0] as unknown as { schema: { columnArray: { name: string }[] } }).schema.columnArray.map((c) => c.name);
    expect(created).toEqual(logSheetsV2Columns.map((c) => c.name));
    expect(created).not.toContain('columns_json');
    expect(migrations.maxVersion).toBeGreaterThanOrEqual(3);
  });
});

describe('column customisation compatibility', () => {
  const base = {
    version: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    expenses: [],
    people: [],
    settings: { currencyCode: 'PKR', themePreference: 'dark' },
  };
  const sheet = { id: 's1', title: 'March', month: '2026-03', rows: [{ id: 'r1', rhPresent: 1 }], createdAt: 1, updatedAt: 2 };

  it('restores old backups without columns or extra values', () => {
    const [restored] = logSheetsForRestore({ ...base, logSheets: [sheet] } as unknown as BackupPayload, () => true)!;
    expect(restored.columns).toBeUndefined();
    expect(restored.rows[0].extra).toBeUndefined();
    expect(keys(restored.columns)).toEqual([...LOG_FIELDS]);
  });

  it('restores columns and custom values, dropping malformed ones', () => {
    const payload = {
      ...base,
      logSheets: [
        {
          ...sheet,
          columns: { builtIn: { diesel: { label: 'Fuel' } }, custom: [{ id: 'c_a', label: 'Oil', kind: 'number' }] },
          rows: [{ id: 'r1', extra: { c_a: 2.5, junk: { x: 1 } } }],
        },
      ],
    } as unknown as BackupPayload;
    const [restored] = logSheetsForRestore(payload, () => true)!;
    expect(labelFor(restored.columns, 'diesel')).toBe('Fuel');
    expect(restored.columns?.custom).toEqual([{ id: 'c_a', label: 'Oil', kind: 'number' }]);
    expect(restored.rows[0].extra).toEqual({ c_a: 2.5 });
  });

  it('exports CSV with renamed, hidden and custom columns', () => {
    let columns = renameColumn(DEFAULT_COLUMNS, 'diesel', 'Fuel');
    columns = setColumnHidden(columns, 'maintenance', true);
    columns = { ...columns, custom: [{ id: 'c_a', label: 'Oil', kind: 'number' }, { id: 'c_b', label: 'By', kind: 'text' }] };
    const s: LogSheet = {
      id: 's1',
      title: 'Gen',
      month: '2026-03',
      createdAt: 0,
      updatedAt: 0,
      columns,
      rows: [{ ...emptyLogRow('2026-03-05'), diesel: 3, maintenance: 9, extra: { c_a: 0.125, c_b: 'Ali' } }],
    };
    const [header, line] = buildLogSheetCsv(s).replace('﻿', '').split('\r\n');
    expect(header).toBe(
      'Date,Present R/H,Previous R/H,Difference,Present amount,Previous amount,Difference,Fuel,Cost,Remarks,Oil,By',
    );
    expect(line).toBe('05-03-26,,,,,,,3,,,0.125,Ali');
    const all = buildAllLogSheetsCsv([s, { ...s, id: 's2', columns: undefined }]).split('\r\n')[0];
    expect(all).toContain('Maintenance');
    expect(all.endsWith('Oil,By')).toBe(true);
  });
});
