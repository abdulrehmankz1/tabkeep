import { BackupPayload, isValidBackupPayload, logSheetsForRestore } from '../lib/backupPayload';
import { countFlags } from '../lib/logSheetParser';

describe('isValidBackupPayload', () => {
  it('accepts a well-formed payload', () => {
    expect(
      isValidBackupPayload({
        version: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        expenses: [],
        people: [],
        settings: { currencyCode: 'PKR', themePreference: 'dark' },
      }),
    ).toBe(true);
  });

  it('rejects null and non-objects', () => {
    expect(isValidBackupPayload(null)).toBe(false);
    expect(isValidBackupPayload('not a backup')).toBe(false);
    expect(isValidBackupPayload(42)).toBe(false);
  });

  it('rejects a payload missing expenses or people arrays', () => {
    expect(isValidBackupPayload({ people: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } })).toBe(false);
    expect(isValidBackupPayload({ expenses: [], settings: { currencyCode: 'PKR', themePreference: 'dark' } })).toBe(false);
  });

  it('rejects a payload with a malformed settings object', () => {
    expect(isValidBackupPayload({ expenses: [], people: [], settings: { currencyCode: 'PKR' } })).toBe(false);
    expect(isValidBackupPayload({ expenses: [], people: [] })).toBe(false);
  });
});

describe('backup log sheets compatibility', () => {
  const base = {
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    expenses: [],
    people: [],
    settings: { currencyCode: 'PKR', themePreference: 'dark' },
  };
  const sheet = {
    id: 's1',
    title: 'March',
    month: '2026-03',
    rows: [],
    imageUri: 'file:///docs/log-sheets/s1.jpg',
    createdAt: 1,
    updatedAt: 2,
  };

  it('accepts v1 backups without log sheets and leaves them untouched on restore', () => {
    expect(isValidBackupPayload(base)).toBe(true);
    expect(logSheetsForRestore(base as BackupPayload, () => true)).toBeNull();
  });

  it('accepts v2 backups with log sheets', () => {
    expect(isValidBackupPayload({ ...base, version: 2, logSheets: [sheet] })).toBe(true);
  });

  it('rejects malformed log sheets', () => {
    expect(isValidBackupPayload({ ...base, logSheets: 'nope' })).toBe(false);
    expect(isValidBackupPayload({ ...base, logSheets: [{ ...sheet, rows: undefined }] })).toBe(false);
  });

  it('drops photo URIs that do not exist on this device', () => {
    const payload = { ...base, version: 2, logSheets: [sheet] } as BackupPayload;
    expect(logSheetsForRestore(payload, () => false)?.[0].imageUri).toBeUndefined();
    expect(logSheetsForRestore(payload, () => true)?.[0].imageUri).toBe(sheet.imageUri);
  });

  it('normalizes malformed rows and drops duplicate sheet ids', () => {
    const payload = {
      ...base,
      version: 2,
      logSheets: [
        { ...sheet, month: undefined, rows: [{ id: 'r1', rhPresent: 5, rhDiff: 'x' }, { id: 'r1' }, null] },
        { ...sheet, title: 'Duplicate' },
      ],
    } as unknown as BackupPayload;
    const restored = logSheetsForRestore(payload, () => true)!;
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ title: 'March', month: null });
    const [first, second] = restored[0].rows;
    expect(restored[0].rows).toHaveLength(2);
    expect(first).toMatchObject({ id: 'r1', rhPresent: 5, rhDiff: null, date: null, remarks: '', flags: {} });
    expect(second.id).not.toBe('r1');
    expect(countFlags(restored[0].rows, 'check')).toBe(0);
  });
});
