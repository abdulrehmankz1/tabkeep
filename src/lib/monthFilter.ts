import { type Language, translate } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';

function currentLanguage(): Language {
  return useSettingsStore.getState().language;
}

function monthKey(dateStr: string): string {
  const [year, month] = dateStr.split('-').map(Number);
  return `${year}-${month - 1}`;
}

function monthStart(monthsAgo = 0): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
}

function currentMonthKey(monthsAgo = 0): string {
  const d = monthStart(monthsAgo);
  return `${d.getFullYear()}-${d.getMonth()}`;
}

export function isInMonth(dateStr: string, monthsAgo = 0): boolean {
  return monthKey(dateStr) === currentMonthKey(monthsAgo);
}

export function monthName(monthsAgo = 0, language: Language = currentLanguage()): string {
  return translate(language, `reports.monthLong.${monthStart(monthsAgo).getMonth() + 1}`);
}

export function monthYearLabel(monthsAgo = 0, language: Language = currentLanguage()): string {
  return `${monthName(monthsAgo, language)} ${monthStart(monthsAgo).getFullYear()}`;
}

// Days to divide "daily average" by: elapsed days if viewing the current month, full month length otherwise.
export function daysForAverage(monthsAgo = 0): number {
  const now = new Date();
  if (monthsAgo === 0) return now.getDate();
  const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo + 1, 0);
  return d.getDate();
}
