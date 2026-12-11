// Pure keypad-input reducer, kept separate from UI so it's easy to unit test.

export const MAX_INTEGER_DIGITS = 10;

export function applyKey(raw: string, key: string): string {
  if (key === 'back') return raw.slice(0, -1);

  if (key === '.') {
    if (raw.includes('.')) return raw;
    return raw === '' ? '0.' : raw + '.';
  }

  const [whole, decimals] = raw.split('.');
  if (decimals && decimals.length >= 2) return raw;
  if (raw === '0') return key;
  if (decimals === undefined && whole.length >= MAX_INTEGER_DIGITS) return raw;
  return raw + key;
}

export function paisasToRaw(paisas: number): string {
  const abs = Math.abs(Math.round(paisas));
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  if (cents === 0) return String(whole);
  return `${whole}.${String(cents).padStart(2, '0').replace(/0$/, '')}`;
}

export function rawToPaisas(raw: string): number {
  const value = parseFloat(raw);
  if (Number.isNaN(value)) return 0;
  return Math.round(value * 100);
}
