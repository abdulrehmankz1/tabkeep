import { formatAmount } from '../../lib/money';
import { getCurrentCurrency } from '../../store/useSettingsStore';

export function formatFigure(paisas: number): string {
  const { symbol } = getCurrentCurrency();
  const full = formatAmount(Math.abs(paisas));
  return full.startsWith(symbol) ? full.slice(symbol.length).trim() : full;
}
