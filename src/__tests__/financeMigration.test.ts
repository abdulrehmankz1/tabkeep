import { appSchema, Database } from '@nozbe/watermelondb';
import { schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import migrations from '../db/migrations';
import { ALL_MODEL_CLASSES } from '../db/models';
import schema, { V4_TABLES } from '../db/schema';

const NEW_TABLES = [
  'accounts',
  'incomes',
  'goals',
  'goal_entries',
  'transfers',
  'expense_accounts',
];

function v3Schema() {
  return appSchema({
    version: 3,
    tables: Object.values(schema.tables).filter((t) => !NEW_TABLES.includes(t.name)),
  });
}

describe('schema v4', () => {
  it('adds only the new tables and leaves v3 tables untouched', () => {
    expect(schema.version).toBe(4);
    expect(V4_TABLES.map((t) => t.name)).toEqual(NEW_TABLES);
    expect(Object.keys(schema.tables.expenses.columns).sort()).toEqual(
      [
        'amount',
        'category',
        'created_at',
        'deleted_at',
        'note',
        'occurred_at',
        'receipt_image',
        'source',
      ].sort(),
    );
    const v4 = migrations.sortedMigrations.find((m) => m.toVersion === 4)!;
    expect(
      v4.steps.map((s) => (s as { type: string; schema?: { name: string } }).schema?.name),
    ).toEqual(NEW_TABLES);
    expect(v4.steps.every((s) => s.type === 'create_table')).toBe(true);
  });

  it('migrates a v3 database to v4 keeping every existing row', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const migrationsV3 = schemaMigrations({
      migrations: migrations.sortedMigrations.filter((m) => m.toVersion <= 3).reverse(),
    });
    const adapterV3 = new LokiJSAdapter({
      schema: v3Schema(),
      migrations: migrationsV3,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
    });
    const v3Models = ALL_MODEL_CLASSES.filter((m) => !NEW_TABLES.includes(m.table));
    const dbV3 = new Database({ adapter: adapterV3, modelClasses: v3Models });
    await dbV3.write(async () => {
      await dbV3.get('expenses').create((r) => {
        r._raw.id = 'exp1';
        r._setRaw('amount', -12345);
        r._setRaw('category', 'Food');
        r._setRaw('occurred_at', 1000);
        r._setRaw('source', 'manual');
        r._setRaw('created_at', 1000);
      });
      await dbV3.get('people').create((r) => {
        r._raw.id = 'p1';
        r._setRaw('name', 'Ali');
        r._setRaw('created_at', 1);
      });
    });

    const adapterV4 = await adapterV3.testClone({ schema, migrations });
    const dbV4 = new Database({ adapter: adapterV4, modelClasses: ALL_MODEL_CLASSES });
    const expenses = await dbV4.get('expenses').query().fetch();
    expect(expenses.map((e) => [e.id, e._getRaw('amount')])).toEqual([['exp1', -12345]]);
    expect((await dbV4.get('people').query().fetch()).map((p) => p.id)).toEqual(['p1']);
    for (const table of NEW_TABLES) expect(await dbV4.get(table).query().fetchCount()).toBe(0);
    await dbV4.write(async () => {
      await dbV4.get('accounts').create((r) => {
        r._setRaw('name', 'Primary');
        r._setRaw('kind', 'cash');
        r._setRaw('is_default', true);
      });
    });
    expect(await dbV4.get('accounts').query().fetchCount()).toBe(1);
  });
});
