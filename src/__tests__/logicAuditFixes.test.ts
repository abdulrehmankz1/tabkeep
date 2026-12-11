import { BIN_RETENTION_DAYS, daysLeftInBin, isExpiredInBin } from '../lib/bin';
import { CATEGORY_META } from '../lib/categoryMeta';
import { groupCategoryTotals } from '../lib/categories';
import { mapLocalToServer, mapServerToLocal } from '../lib/sync/mapping';

const DAY = 86400000;

describe('sync mapping category fallback', () => {
  const row = { id: 'e1', amount: -500, occurred_at: 1, source: 'manual', created_at: 1 };

  it('falls back to the built-in Other category when the server row has none', () => {
    const local = mapServerToLocal({ expenses: { created: [{ ...row, category: null }], updated: [{ ...row, id: 'e2' }] } });
    const created = local.expenses.created ?? [];
    const updated = local.expenses.updated ?? [];
    expect(created[0].category).toBe('Other');
    expect(updated[0].category).toBe('Other');
    expect(Object.prototype.hasOwnProperty.call(CATEGORY_META, created[0].category)).toBe(true);
  });

  it('groups a category-less synced row together with Other', () => {
    const local = mapServerToLocal({ expenses: { created: [{ ...row, category: null }] } });
    const synced = (local.expenses.created ?? [])[0];
    const groups = groupCategoryTotals([
      { category: 'Other', amount: -1000 },
      { category: synced.category as string, amount: synced.amount as number },
    ]);
    expect(groups).toEqual([{ name: 'Other', total: 1500 }]);
  });

  it('uses the same fallback when pushing and keeps real categories untouched', () => {
    const out = mapLocalToServer(
      { expenses: { created: [{ ...row }, { ...row, id: 'e3', category: 'Food' }] } },
      { expenses: [], people: [], transactions: [] },
    );
    expect(out.expenses.created.map((r) => r.category)).toEqual(['Other', 'Food']);
  });

  it('never moves ledger transactions into expenses', () => {
    const local = mapServerToLocal({
      transactions: { created: [{ id: 't1', person_id: 'p1', amount: 900, direction: 'gave', occurred_at: 1, created_at: 1 }] },
    });
    expect(local.expenses.created).toEqual([]);
    expect((local.transactions.created ?? []).length).toBe(1);
  });
});

describe('bin retention clamp', () => {
  it('never reports more days than the retention window when the device clock moved back', () => {
    expect(daysLeftInBin(Date.now() + 3 * DAY)).toBe(BIN_RETENTION_DAYS);
    expect(daysLeftInBin(Date.now())).toBe(BIN_RETENTION_DAYS);
  });

  it('counts down and expires at the retention boundary', () => {
    expect(daysLeftInBin(Date.now() - 10 * DAY)).toBe(BIN_RETENTION_DAYS - 10);
    expect(daysLeftInBin(Date.now() - (BIN_RETENTION_DAYS + 5) * DAY)).toBe(0);
    expect(isExpiredInBin(Date.now() - BIN_RETENTION_DAYS * DAY)).toBe(true);
    expect(isExpiredInBin(Date.now() - (BIN_RETENTION_DAYS - 1) * DAY)).toBe(false);
  });

  it('never treats a missing or zero bin time as expired', () => {
    expect(isExpiredInBin(0)).toBe(false);
    expect(isExpiredInBin(-1)).toBe(false);
    expect(isExpiredInBin(Number.NaN)).toBe(false);
  });
});

describe('sync mapping numeric safety', () => {
  const row = { id: 'e1', amount: -500, category: 'Food', occurred_at: 5, source: 'manual', created_at: 5 };
  const pull = (extra: Record<string, unknown>) =>
    (mapServerToLocal({ expenses: { created: [{ ...row, ...extra }] } }).expenses.created ?? [])[0];

  it('keeps a live row live when the server sends a zero or invalid bin time', () => {
    expect(pull({ deleted_at: 0 }).deleted_at).toBeNull();
    expect(pull({ deleted_at: -5 }).deleted_at).toBeNull();
    expect(pull({ deleted_at: 'abc' }).deleted_at).toBeNull();
    expect(pull({ deleted_at: null }).deleted_at).toBeNull();
  });

  it('keeps a real bin time and numeric strings', () => {
    expect(pull({ deleted_at: 1700000000000 }).deleted_at).toBe(1700000000000);
    expect(pull({ deleted_at: '1700000000000', amount: '-750' })).toMatchObject({ deleted_at: 1700000000000, amount: -750 });
  });

  it('never lets a non-numeric amount turn totals into NaN', () => {
    const synced = pull({ amount: 'oops' });
    expect(synced.amount).toBe(0);
    const groups = groupCategoryTotals([
      { category: 'Food', amount: -1000 },
      { category: synced.category as string, amount: synced.amount as number },
    ]);
    expect(groups).toEqual([{ name: 'Food', total: 1000 }]);
  });

  it('drops a zero bin time when pushing too', () => {
    const out = mapLocalToServer(
      { people: { updated: [{ id: 'p1', name: 'Ali', created_at: 5, deleted_at: 0 }] } },
      { expenses: [], people: [], transactions: [] },
    );
    expect(out.people.updated[0].deleted_at).toBeNull();
  });
});
