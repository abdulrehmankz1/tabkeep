import type { Tone } from './format';

export type AmountTone = Tone;

export function amountPrefix(tone: AmountTone, amount: string): string {
  if (tone === 'neutral' || /^[+\-−]/.test(amount)) return '';
  return tone === 'in' ? '+' : '-';
}
