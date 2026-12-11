import { formatAmount } from '../../lib/money';
import { getCurrentCurrency } from '../../store/useSettingsStore';

export type Tone = 'in' | 'out' | 'neutral';

export interface AmountParts {
  symbol: string;
  number: string;
  negative: boolean;
}

export function splitAmount(paisas: number): AmountParts {
  const symbol = getCurrentCurrency().symbol;
  const full = formatAmount(Math.abs(paisas));
  const number = full.startsWith(symbol) ? full.slice(symbol.length).trim() : full;
  return { symbol, number, negative: paisas < 0 };
}

export function toneForBalance(balance: number): Tone {
  if (balance > 0) return 'in';
  if (balance < 0) return 'out';
  return 'neutral';
}

export function signFor(tone: Tone): string {
  if (tone === 'in') return '+';
  if (tone === 'out') return '-';
  return '';
}
