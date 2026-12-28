import { isValidBackupPayload } from '../lib/backupPayload';
import { PHONE_ISSUE_KEYS, phoneEditIssue, phoneErrorKey } from '../lib/contactPhone';
import { translate } from '../i18n';

describe('phoneEditIssue', () => {
  it('skips validation when the value matches the saved phone', () => {
    expect(phoneEditIssue('12', '12')).toBeNull();
    expect(phoneEditIssue(' 12 ', '12')).toBeNull();
    expect(phoneEditIssue('abc', 'abc')).toBeNull();
  });

  it('validates edited values with the shared rules', () => {
    expect(phoneEditIssue('123', '12')).toBe('tooShort');
    expect(phoneEditIssue('030012345678', '')).toBe('tooLong');
    expect(phoneEditIssue('03001234567', undefined)).toBeNull();
    expect(phoneEditIssue('12a4567', null)).toBe('invalid');
    expect(phoneEditIssue('', '03001234567')).toBeNull();
  });
});

describe('phoneErrorKey', () => {
  it('hides tooShort until touched and shows other issues immediately', () => {
    expect(phoneErrorKey('tooShort', false)).toBeUndefined();
    expect(phoneErrorKey('tooShort', true)).toBe('people.add.phoneTooShort');
    expect(phoneErrorKey('tooLong', false)).toBe('people.add.phoneTooLong');
    expect(phoneErrorKey('invalid', false)).toBe('people.add.phoneInvalid');
    expect(phoneErrorKey(null, true)).toBeUndefined();
  });

  it('backup restore still accepts legacy phones that fail validation', () => {
    const payload = {
      version: 2,
      expenses: [],
      people: ['12', 'call me', '0300123456789012'].map((phone, i) => ({
        name: `P${i}`,
        phone,
        createdAt: '2024-01-01T00:00:00.000Z',
        entries: [],
      })),
      settings: { currencyCode: 'PKR', themePreference: 'system' },
    };
    expect(isValidBackupPayload(payload)).toBe(true);
  });

  it('maps every issue to a translated string in en and ur', () => {
    for (const key of Object.values(PHONE_ISSUE_KEYS)) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('ur', key)).not.toBe(key);
    }
  });
});
