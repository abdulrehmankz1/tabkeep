import {
  firstContactPhone,
  normalizeContactPhone,
  phoneEditIssue,
  phoneErrorKey,
  validatePhone,
} from '../lib/contactPhone';

describe('normalizeContactPhone', () => {
  it('keeps local 03 numbers and strips separators', () => {
    expect(normalizeContactPhone('0300 1234567')).toBe('03001234567');
    expect(normalizeContactPhone('0300-123-4567')).toBe('03001234567');
  });

  it('keeps the +92 international format', () => {
    expect(normalizeContactPhone('+92 300 1234567')).toBe('+923001234567');
    expect(normalizeContactPhone('+92 (300) 123-4567')).toBe('+923001234567');
  });

  it('works the same for numbers from any country', () => {
    expect(normalizeContactPhone('+1 (415) 555-2671')).toBe('+14155552671');
    expect(normalizeContactPhone('+44 7911 123456')).toBe('+447911123456');
    expect(normalizeContactPhone('+971 50 123 4567')).toBe('+971501234567');
    expect(normalizeContactPhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizeContactPhone('0044 7911 123456')).toBe('00447911123456');
    expect(normalizeContactPhone('(020) 7946 0958')).toBe('02079460958');
  });

  it('drops extensions', () => {
    expect(normalizeContactPhone('+1 415 555 2671 ext. 12')).toBe('+14155552671');
    expect(normalizeContactPhone('+1 415 555 2671 x12')).toBe('+14155552671');
  });

  it('returns empty for missing or non-numeric values', () => {
    expect(normalizeContactPhone(undefined)).toBe('');
    expect(normalizeContactPhone('   ')).toBe('');
    expect(normalizeContactPhone('n/a')).toBe('');
  });
});

describe('firstContactPhone', () => {
  it('skips empty entries and returns the first usable number', () => {
    expect(
      firstContactPhone([{ number: '' }, { number: null }, { number: '+92 321 7654321' }]),
    ).toBe('+923217654321');
  });

  it('returns empty when there are no phones', () => {
    expect(firstContactPhone(undefined)).toBe('');
    expect(firstContactPhone([])).toBe('');
  });
});

describe('validatePhone', () => {
  it('accepts empty and valid numbers', () => {
    expect(validatePhone('')).toBeNull();
    expect(validatePhone('03001234567')).toBeNull();
    expect(validatePhone('0300 123 4567')).toBeNull();
    expect(validatePhone('+92 300 1234567')).toBeNull();
    expect(validatePhone('+1 (415) 555-2671')).toBeNull();
    expect(validatePhone('021 3456 7890')).toBeNull();
  });

  it('rejects local mobile numbers that are not 11 digits', () => {
    expect(validatePhone('030012345678')).toBe('tooLong');
    expect(validatePhone('0300123456')).toBe('tooShort');
  });

  it('rejects international numbers over 15 digits or under 8', () => {
    expect(validatePhone('+9230012345678901')).toBe('tooLong');
    expect(validatePhone('+9230')).toBe('tooShort');
  });

  it('rejects letters and misplaced plus signs', () => {
    expect(validatePhone('0300abc4567')).toBe('invalid');
    expect(validatePhone('03+0012345')).toBe('invalid');
  });
});

describe('validatePhone edge cases', () => {
  it('handles separators, brackets and the 00 prefix', () => {
    expect(validatePhone('  0300-123-4567  ')).toBeNull();
    expect(validatePhone('(021) 3456-7890')).toBeNull();
    expect(validatePhone('0092 300 1234567')).toBeNull();
    expect(validatePhone('0092 30')).toBe('tooShort');
    expect(validatePhone('009230012345678901')).toBe('tooLong');
    expect(validatePhone('+9203001234567')).toBeNull();
  });

  it('treats a lone plus or bracket as too short, not invalid', () => {
    expect(validatePhone('+')).toBe('tooShort');
    expect(validatePhone('(')).toBe('tooShort');
  });

  it('flags pasted text and long pastes', () => {
    expect(validatePhone('Call me 0300 1234567')).toBe('invalid');
    expect(validatePhone('+92300123456789012345')).toBe('tooLong');
    expect(validatePhone('03001234567890123456')).toBe('tooLong');
  });

  it('accepts Arabic-Indic and Extended Arabic-Indic digits and unicode dashes', () => {
    expect(validatePhone('٠٣٠٠١٢٣٤٥٦٧')).toBeNull();
    expect(validatePhone('۰۳۰۰ ۱۲۳۴۵۶۷')).toBeNull();
    expect(validatePhone('+۹۲ ۳۰۰')).toBe('tooShort');
    expect(validatePhone('0300–123–4567')).toBeNull();
    expect(normalizeContactPhone('+٩٢ ٣٠٠ ١٢٣٤٥٦٧')).toBe('+923001234567');
  });
});

describe('phoneEditIssue and phoneErrorKey', () => {
  it('skips validation when the phone matches the saved legacy value', () => {
    expect(phoneEditIssue('12', '12')).toBeNull();
    expect(phoneEditIssue(' 12 ', '12')).toBeNull();
    expect(phoneEditIssue('123', '12')).toBe('tooShort');
    expect(phoneEditIssue('', '12')).toBeNull();
  });

  it('hides tooShort until touched but shows other issues immediately', () => {
    expect(phoneErrorKey('tooShort', false)).toBeUndefined();
    expect(phoneErrorKey('tooShort', true)).toBe('people.add.phoneTooShort');
    expect(phoneErrorKey('tooLong', false)).toBe('people.add.phoneTooLong');
    expect(phoneErrorKey('invalid', false)).toBe('people.add.phoneInvalid');
    expect(phoneErrorKey(null, true)).toBeUndefined();
  });
});
