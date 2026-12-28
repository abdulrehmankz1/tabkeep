import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({
    schema: sch,
    migrations: mig,
    useWebWorker: false,
    useIncrementalIndexedDB: false,
  });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});

import { database } from '../db/index';
import { createAccount, ensureDefaultAccount } from '../db/repositories/accounts';
import {
  addGoalEntry,
  createGoal,
  fetchAllGoals,
  markGoalBought,
  updateGoalEntry,
} from '../db/repositories/goals';
import { goalHeld } from '../lib/goalProgress';
import { PRIMARY_ACCOUNT_ID } from '../lib/accountMeta';

const T0 = new Date(2026, 5, 1, 9);

async function setup() {
  await ensureDefaultAccount(T0.getTime());
  const bank = await createAccount({ name: 'HBL', kind: 'bank', openingBalance: 0 });
  const goal = await createGoal({
    name: 'Bike',
    icon: 'wallet',
    color: '#8FB3E0',
    targetAmount: 15000000,
  });
  return { bank, goal };
}

const held = async () => goalHeld((await fetchAllGoals()).entries);

beforeEach(async () => {
  await database.write(() => database.unsafeResetDatabase());
  await AsyncStorage.clear();
});

describe('updateGoalEntry', () => {
  it('changes the amount, account, note and date of a deposit', async () => {
    const { bank, goal } = await setup();
    const e = await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 100000,
      occurredAt: T0,
    });
    const later = new Date(2026, 5, 3, 15);
    const out = await updateGoalEntry(e.id, {
      accountId: bank.id,
      amount: 250000,
      note: ' fixed typo ',
      occurredAt: later,
    });
    expect(out).toMatchObject({
      id: e.id,
      accountId: bank.id,
      amount: 250000,
      note: 'fixed typo',
      occurredAt: later.getTime(),
      kind: 'deposit',
    });
    expect(await held()).toBe(250000);
  });

  it('clears the note when null is passed and keeps untouched fields', async () => {
    const { goal } = await setup();
    const e = await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 5000,
      note: 'first',
      occurredAt: T0,
    });
    const out = await updateGoalEntry(e.id, { note: null });
    expect(out.note).toBeUndefined();
    expect(out.amount).toBe(5000);
    expect(out.accountId).toBe(PRIMARY_ACCOUNT_ID);
  });

  it('rejects a deposit change that would leave a later withdrawal uncovered', async () => {
    const { goal } = await setup();
    const d = await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 100000,
      occurredAt: T0,
    });
    await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'withdraw',
      amount: 60000,
      occurredAt: T0,
    });
    await expect(updateGoalEntry(d.id, { amount: 50000 })).rejects.toThrow(/later withdrawal/);
    expect(await held()).toBe(40000);
    await expect(updateGoalEntry(d.id, { amount: 60000 })).resolves.toBeDefined();
    expect(await held()).toBe(0);
  });

  it('rejects raising a withdrawal above what is saved, allows up to the full amount', async () => {
    const { goal } = await setup();
    await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 100000,
      occurredAt: T0,
    });
    const w = await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'withdraw',
      amount: 30000,
      occurredAt: T0,
    });
    await expect(updateGoalEntry(w.id, { amount: 100001 })).rejects.toThrow(/more than is saved/);
    await updateGoalEntry(w.id, { amount: 100000 });
    expect(await held()).toBe(0);
  });

  it('rejects zero, negative or fractional amounts, bad dates and unknown accounts', async () => {
    const { goal } = await setup();
    const e = await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 1000,
      occurredAt: T0,
    });
    await expect(updateGoalEntry(e.id, { amount: 0 })).rejects.toThrow();
    await expect(updateGoalEntry(e.id, { amount: -5 })).rejects.toThrow();
    await expect(updateGoalEntry(e.id, { amount: 10.5 })).rejects.toThrow();
    await expect(updateGoalEntry(e.id, { occurredAt: new Date(NaN) })).rejects.toThrow();
    await expect(updateGoalEntry(e.id, { accountId: 'nope' })).rejects.toThrow();
    expect(await held()).toBe(1000);
  });

  it('refuses to edit a purchase entry or an entry of a completed goal', async () => {
    const { goal } = await setup();
    const e = await addGoalEntry(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      kind: 'deposit',
      amount: 200000,
      occurredAt: T0,
    });
    await markGoalBought(goal.id, {
      accountId: PRIMARY_ACCOUNT_ID,
      price: 150000,
      createExpense: false,
      category: 'other',
      occurredAt: T0,
    });
    const { entries } = await fetchAllGoals();
    const purchase = entries.find((x) => x.kind === 'purchase');
    expect(purchase).toBeDefined();
    await expect(updateGoalEntry(purchase!.id, { amount: 1 })).rejects.toThrow(/purchase/);
    await expect(updateGoalEntry(e.id, { amount: 1000 })).rejects.toThrow(/not active/);
  });
});
