function asciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[‐-―−]/g, '-');
}

export function normalizeContactPhone(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = asciiDigits(raw).trim().split(/\s*(?:ext\.?|x|#|;|,)/i)[0] ?? '';
  const plus = trimmed.startsWith('+') ? '+' : '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return `${plus}${digits}`.slice(0, 20);
}

export function firstContactPhone(
  phones: readonly { number?: string | null }[] | undefined,
): string {
  for (const entry of phones ?? []) {
    const normalized = normalizeContactPhone(entry.number);
    if (normalized) return normalized;
  }
  return '';
}

export type PhoneIssue = 'tooShort' | 'tooLong' | 'invalid';

export function validatePhone(raw: string | undefined | null): PhoneIssue | null {
  const text = asciiDigits(raw ?? '').trim();
  if (!text) return null;
  if (!/^\+?[\d\s().-]*$/.test(text) || text.indexOf('+') > 0) return 'invalid';
  const international = text.startsWith('+');
  const digits = text.replace(/\D/g, '');
  if (!digits) return 'tooShort';
  if (international) {
    if (digits.length < 8) return 'tooShort';
    return digits.length > 15 ? 'tooLong' : null;
  }
  if (digits.startsWith('00')) {
    if (digits.length < 10) return 'tooShort';
    return digits.length > 17 ? 'tooLong' : null;
  }
  if (digits.startsWith('03')) {
    if (digits.length < 11) return 'tooShort';
    return digits.length > 11 ? 'tooLong' : null;
  }
  if (digits.startsWith('0')) {
    if (digits.length < 7) return 'tooShort';
    return digits.length > 11 ? 'tooLong' : null;
  }
  if (digits.length < 7) return 'tooShort';
  return digits.length > 15 ? 'tooLong' : null;
}

export const PHONE_ISSUE_KEYS: Record<PhoneIssue, string> = {
  tooShort: 'people.add.phoneTooShort',
  tooLong: 'people.add.phoneTooLong',
  invalid: 'people.add.phoneInvalid',
};

export function phoneEditIssue(
  value: string | undefined | null,
  saved: string | undefined | null,
): PhoneIssue | null {
  if ((value ?? '').trim() === (saved ?? '').trim()) return null;
  return validatePhone(value);
}

export function phoneErrorKey(issue: PhoneIssue | null, touched: boolean): string | undefined {
  if (!issue || (!touched && issue === 'tooShort')) return undefined;
  return PHONE_ISSUE_KEYS[issue];
}
