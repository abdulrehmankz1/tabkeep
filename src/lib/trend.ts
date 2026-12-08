import { type Language, translate } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';

export interface SpendTrend {
  text: string;
  good: boolean;
}

export function spendTrend(
  thisTotal: number,
  lastTotal: number,
  lastMonthLabel: string,
  language: Language = useSettingsStore.getState().language,
): SpendTrend | null {
  if (!(lastTotal > 0) || !Number.isFinite(thisTotal)) return null;
  const pct = Math.round((Math.abs(thisTotal - lastTotal) / lastTotal) * 100);
  const good = thisTotal <= lastTotal;
  if (pct === 0) return { text: translate(language, 'reports.trend.same', { month: lastMonthLabel }), good };
  return {
    text: translate(language, good ? 'reports.trend.less' : 'reports.trend.more', { pct, month: lastMonthLabel }),
    good,
  };
}
