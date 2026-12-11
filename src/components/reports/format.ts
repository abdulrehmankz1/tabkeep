import type { Language } from '../../i18n';
import { dateGroupFor, formatDisplayDate } from '../../lib/dateGroup';
import { useSettingsStore } from '../../store/useSettingsStore';

export function dateFromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function labelForIso(iso: string, language: Language = useSettingsStore.getState().language): string {
  const date = dateFromIso(iso);
  const label = dateGroupFor(date, language);
  if (date.getFullYear() === new Date().getFullYear()) return label;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return label;
  return formatDisplayDate(date, language);
}

export function sharePercents(totals: number[]): number[] {
  const sum = totals.reduce((a, b) => a + b, 0);
  if (sum <= 0) return totals.map(() => 0);
  const raw = totals.map((t) => (t / sum) * 100);
  const floors = raw.map((r) => Math.floor(r));
  let remaining = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (remaining <= 0) break;
    floors[i] += 1;
    remaining -= 1;
  }
  return floors;
}

export function formatPercent(value: number, total: number, rounded: number): string {
  if (total > 0 && value > 0 && rounded < 1) return '<1%';
  return `${rounded}%`;
}
