import { type Language, translate } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';

function currentLanguage(): Language {
  return useSettingsStore.getState().language;
}

export function shortMonth(month: number, language: Language = currentLanguage()): string {
  return translate(language, `dates.month.${month}`);
}

function isSameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

export function dateGroupFor(date: Date, language: Language = currentLanguage()): string {
  const now = new Date();
  if (isSameDay(date, now)) return translate(language, 'dates.today');
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, yesterday)) return translate(language, 'dates.yesterday');
  return `${date.getDate()} ${shortMonth(date.getMonth() + 1, language)}`;
}

export function isoDateFor(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(date: Date, language: Language = currentLanguage()): string {
  if (isSameDay(date, new Date())) return translate(language, 'dates.today');
  return `${date.getDate()} ${shortMonth(date.getMonth() + 1, language)} ${date.getFullYear()}`;
}

export function formatDisplayTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function dateFromIso(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function dayLabelForIso(iso: string, language: Language = currentLanguage()): string {
  const date = dateFromIso(iso);
  return date ? dateGroupFor(date, language) : iso;
}
