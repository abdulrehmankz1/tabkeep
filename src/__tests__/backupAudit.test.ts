import { BackupPayload, isValidBackupPayload, logSheetsForRestore } from '../lib/backupPayload';

const settings = { currencyCode: 'PKR', themePreference: 'dark' };
const person = (over: Record<string, unknown> = {}) => ({
  name: 'Ali',
  createdAt: '2026-01-01T00:00:00.000Z',
  entries: [{ amount: 1000, direction: 'gave', occurredAt: '2026-01-02T00:00:00.000Z', createdAt: '2026-01-02T00:00:00.000Z' }],
  ...over,
});
const payload = (over: Record<string, unknown> = {}) => ({ version: 2, createdAt: '2026-01-01T00:00:00.000Z', expenses: [], people: [person()], settings, ...over });

describe('backup validation of money data', () => {
  it('accepts soft-deleted people with a numeric deletedAt', () => {
    expect(isValidBackupPayload(payload({ people: [person({ deletedAt: 1700000000000 })] }))).toBe(true);
  });
  it('rejects a non-numeric deletedAt that would corrupt the bin', () => {
    expect(isValidBackupPayload(payload({ people: [person({ deletedAt: 'yesterday' })] }))).toBe(false);
  });
  it('rejects fractional, negative, NaN and unsafe entry amounts', () => {
    const bad = [10.5, -1, Number.NaN, 1e300, Number.MAX_SAFE_INTEGER + 2, '100', null];
    for (const amount of bad) {
      const p = person({ entries: [{ amount, direction: 'gave', occurredAt: '2026-01-02', createdAt: '2026-01-02' }] });
      expect(isValidBackupPayload(payload({ people: [p] }))).toBe(false);
    }
  });
  it('rejects an unknown direction', () => {
    const p = person({ entries: [{ amount: 1, direction: 'owe', occurredAt: '2026-01-02', createdAt: '2026-01-02' }] });
    expect(isValidBackupPayload(payload({ people: [p] }))).toBe(false);
  });
  it('accepts zero amount entries', () => {
    const p = person({ entries: [{ amount: 0, direction: 'received', occurredAt: '2026-01-02', createdAt: '2026-01-02' }] });
    expect(isValidBackupPayload(payload({ people: [p] }))).toBe(true);
  });
  it('rejects corrupted shapes', () => {
    expect(isValidBackupPayload(payload({ people: [person({ entries: 'x' })] }))).toBe(false);
    expect(isValidBackupPayload(payload({ people: [person({ name: 5 })] }))).toBe(false);
    expect(isValidBackupPayload(payload({ people: {} }))).toBe(false);
    expect(isValidBackupPayload(payload({ settings: { currencyCode: 'PKR', themePreference: 'neon' } }))).toBe(false);
    expect(isValidBackupPayload(payload({ people: [null] }))).toBe(false);
  });
  it('handles a large dataset', () => {
    const entries = Array.from({ length: 20000 }, (_, i) => ({ amount: i, direction: i % 2 ? 'gave' : 'received', occurredAt: '2026-01-02', createdAt: '2026-01-02' }));
    expect(isValidBackupPayload(payload({ people: [person({ entries })] }))).toBe(true);
  });
  it('survives a JSON round trip unchanged', () => {
    const p = payload({ people: [person({ deletedAt: 5, phone: '0300' })] });
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });
});

describe('backup log sheet restore fidelity', () => {
  const sheet = (rows: unknown[]) => ({ id: 'a', title: 'T', month: '2026-03', rows, createdAt: 1, updatedAt: 2 });
  const restore = (rows: unknown[]) =>
    logSheetsForRestore(payload({ logSheets: [sheet(rows)] }) as unknown as BackupPayload, () => true)![0].rows;

  it('keeps numeric values bit for bit and nulls non finite ones', () => {
    const rows = restore([{ id: 'r1', date: '2026-03-01', rhPresent: 44525.92, rhPrevious: null, rhDiff: Number.NaN, cost: -3.5, remarks: 'x', flags: {} }]);
    expect(rows[0].rhPresent).toBe(44525.92);
    expect(rows[0].cost).toBe(-3.5);
    expect(rows[0].rhDiff).toBeNull();
    expect(rows[0].rhPrevious).toBeNull();
  });
  it('does not turn numeric strings into numbers', () => {
    expect(restore([{ id: 'r', rhPresent: '100' }])[0].rhPresent).toBeNull();
  });
  it('gives duplicate row ids unique ids without dropping rows', () => {
    const rows = restore([{ id: 'same', cost: 1 }, { id: 'same', cost: 2 }]);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    expect(rows.map((r) => r.cost)).toEqual([1, 2]);
  });
  it('v1 backups without log sheets leave existing sheets alone', () => {
    expect(logSheetsForRestore(payload() as unknown as BackupPayload, () => true)).toBeNull();
  });
});
