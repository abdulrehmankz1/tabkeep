import type { PersonEntry } from '../../data/mockPeople';
import { type Language, translate } from '../../i18n';
import { monthName } from '../../lib/monthFilter';

export const PEOPLE_MONTH_ROUTE = '/people-month';

export interface MonthRouteParams {
  personId?: string;
  offset?: number;
}

export function peopleMonthRoute({ personId, offset = 0 }: MonthRouteParams = {}) {
  return {
    pathname: PEOPLE_MONTH_ROUTE,
    params: {
      ...(personId ? { personId } : {}),
      ...(offset > 0 ? { month: String(offset) } : {}),
    },
  } as const;
}

export function parseMonthOffset(param: string | undefined): number {
  return Math.max(0, Math.trunc(Number(param)) || 0);
}

export function hasEntriesAfter(entries: readonly PersonEntry[], monthKey: string): boolean {
  return entries.some((e) => e.date.slice(0, 7) > monthKey);
}

export interface ClosingWords {
  label: string;
  note?: string;
}

export function closingWords(offset: number, hasLater: boolean, language: Language): ClosingWords {
  if (offset === 0 && !hasLater) return { label: translate(language, 'people.month.balanceNow') };
  const month = monthName(offset, language);
  return {
    label: translate(language, 'people.month.balanceEnd', { month }),
    note:
      offset === 0 ? translate(language, 'people.month.laterExcluded', { month }) : undefined,
  };
}
