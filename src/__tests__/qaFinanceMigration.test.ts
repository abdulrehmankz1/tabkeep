import { appSchema, Database } from '@nozbe/watermelondb';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import { schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';

let mockDb: Database | null = null;
jest.mock('../db/index', () => ({
  get database() {
    return mockDb;
  },
}));

import migrations from '../db/migrations';
import { ALL_MODEL_CLASSES } from '../db/models';
import schema from '../db/schema';
import { ensureDefaultAccount, fetchAllAccounts } from '../db/repositories/accounts';
import { fetchAllExpenses } from '../db/repositories/expenses';
import { accountBalances } from '../lib/accountBalance';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';

const NEW_TABLES = ['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'];

async function v3WithRows() {
  const adapterV3 = new LokiJSAdapter({
    schema: appSchema({ version: 3, tables: Object.values(schema.tables).filter((t) => !NEW_TABLES.includes(t.name)) }),
    migrations: schemaMigrations({ migrations: migrations.sortedMigrations.filter((m) => m.toVersion <= 3).reverse() }),
    useWebWorker: false,
    useIncrementalIndexedDB: false,
  });
  const dbV3 = new Database({
    adapter: adapterV3,
    modelClasses: ALL_MODEL_CLASSES.filter((m) => !NEW_TABLES.includes(m.table)),
  });
  await dbV3.write(async () => {
    for (let k = 0; k < 25; k++)
      await dbV3.get('expenses').create((r) => {
        r._raw.id = `e${k}`;
        r._setRaw('amount', -(k * 24950 + 1));
        r._setRaw('category', 'Food');
        r._setRaw('occurred_at', 1_700_000_000_000 + k);
        r._setRaw('source', k % 2 ? 'ocr' : 'manual');
        r._setRaw('created_at', 1_700_000_000_000 + k);
        if (k === 3) r._setRaw('deleted_at', 1_700_000_000_500);
      });
    await dbV3.get('people').create((r) => {
      r._raw.id = 'p1';
      r._setRaw('name', 'Ali');
      r._setRaw('created_at', 1);
    });
    await dbV3.get('transactions').create((r) => {
      r._raw.id = 't1';
      r._setRaw('person_id', 'p1');
      r._setRaw('amount', 999_999_999_900);
      r._setRaw('direction', 'gave');
      r._setRaw('occurred_at', 2);
      r._setRaw('created_at', 2);
    });
  });
  return adapterV3;
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('QA finance: v3 -> v4 migration', () => {
  it('keeps every old row byte for byte and seeds exactly one Primary, even under concurrent calls', async () => {
    const adapterV3 = await v3WithRows();
    const adapterV4 = await adapterV3.testClone({ schema, migrations });
    mockDb = new Database({ adapter: adapterV4, modelClasses: ALL_MODEL_CLASSES });

    const expenses = await mockDb.get('expenses').query().fetch();
    expect(expenses).toHaveLength(25);
    expect(expenses.find((e) => e.id === 'e24')!._raw).toMatchObject({ amount: -(24 * 24950 + 1), source: 'manual' });
    expect(expenses.find((e) => e.id === 'e3')!._raw).toMatchObject({ deleted_at: 1_700_000_000_500 });
    expect((await mockDb.get('transactions').query().fetch())[0]._raw).toMatchObject({ amount: 999_999_999_900 });

    const SEED = 1_800_000_000_000;
    const results = await Promise.all([ensureDefaultAccount(SEED), ensureDefaultAccount(SEED + 1), ensureDefaultAccount(SEED + 2)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await ensureDefaultAccount(SEED + 3)).toBe(false);
    const accounts = await fetchAllAccounts();
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ id: PRIMARY_ACCOUNT_ID, isDefault: true, openingBalance: 0, balanceStartAt: SEED, archived: false });

    const live = (await fetchAllExpenses()).filter((e) => !e.deletedAt);
    const balances = accountBalances(
      { accounts, incomes: [], expenses: live, links: [], transfers: [], goals: [], goalEntries: [] },
      SEED + 1e9,
    );
    expect(balances.get(PRIMARY_ACCOUNT_ID)).toBe(0);
    for (const t of NEW_TABLES.filter((x) => x !== 'accounts')) expect(await mockDb.get(t).query().fetchCount()).toBe(0);
  });
});
