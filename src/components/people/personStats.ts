import { useSettingsStore } from '../../store/useSettingsStore';
import { PersonEntry } from '../../data/mockPeople';
import { type Language, translate } from '../../i18n';
import { isoDateFor, shortMonth } from '../../lib/dateGroup';
import { formatAmount } from '../../lib/money';

export interface PersonStats {
  totalGave: number;
  totalReceived: number;
  count: number;
  lastActivity: string | null;
}

function parseIso(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

function shiftIso(iso: string, days: number): string {
  const { y, m, d } = parseIso(iso);
  return isoDateFor(new Date(y, m - 1, d + days));
}

export function labelForIsoDate(iso: string, todayKey: string, language?: Language): string {
  const lang = language ?? useSettingsStore.getState().language;
  if (iso === todayKey) return translate(lang, 'dates.today');
  if (iso === shiftIso(todayKey, -1)) return translate(lang, 'dates.yesterday');
  const { y, m, d } = parseIso(iso);
  const base = `${d} ${shortMonth(m, lang)}`;
  return y === parseIso(todayKey).y ? base : `${base} ${y}`;
}

export function sortNewestFirst(entries: PersonEntry[]): PersonEntry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.occurredAt - a.entry.occurredAt || a.index - b.index)
    .map(({ entry }) => entry);
}

export function lastActivityLabel(entries: PersonEntry[], todayKey: string, language?: Language): string | null {
  if (entries.length === 0) return null;
  let latest = entries[0];
  for (const e of entries) if (e.occurredAt > latest.occurredAt) latest = e;
  return labelForIsoDate(latest.date, todayKey, language);
}

export function computeStats(entries: PersonEntry[], todayKey: string, language?: Language): PersonStats {
  let totalGave = 0;
  let totalReceived = 0;
  for (const e of entries) {
    if (e.direction === 'gave') totalGave += e.amount;
    else totalReceived += e.amount;
  }
  return {
    totalGave,
    totalReceived,
    count: entries.length,
    lastActivity: lastActivityLabel(entries, todayKey, language),
  };
}

export interface EntryGroup {
  key: string;
  label: string;
  items: { entry: PersonEntry; runningBalance: number }[];
}

function runningBalances(newestFirst: PersonEntry[]): Map<string, number> {
  const balances = new Map<string, number>();
  let running = 0;
  for (let i = newestFirst.length - 1; i >= 0; i--) {
    const e = newestFirst[i];
    running += e.direction === 'gave' ? e.amount : -e.amount;
    balances.set(e.id, running);
  }
  return balances;
}

export function groupEntries(entries: PersonEntry[], todayKey: string, language?: Language): EntryGroup[] {
  const newestFirst = sortNewestFirst(entries);
  const balances = runningBalances(newestFirst);
  const groups: EntryGroup[] = [];
  for (const entry of newestFirst) {
    const item = { entry, runningBalance: balances.get(entry.id) ?? 0 };
    const last = groups[groups.length - 1];
    if (last && last.key === entry.date) last.items.push(item);
    else groups.push({ key: entry.date, label: labelForIsoDate(entry.date, todayKey, language), items: [item] });
  }
  return groups;
}

export function monthLabelForIso(iso: string, language?: Language): string {
  const lang = language ?? useSettingsStore.getState().language;
  const { y, m } = parseIso(iso);
  return `${translate(lang, `dates.monthLong.${m}`)} ${y}`;
}

export function entryDayLabel(iso: string, todayKey: string, language?: Language): string {
  const lang = language ?? useSettingsStore.getState().language;
  if (iso === todayKey || iso === shiftIso(todayKey, -1)) return labelForIsoDate(iso, todayKey, lang);
  const { y, m, d } = parseIso(iso);
  const weekday = translate(lang, `dates.weekdayShort.${new Date(y, m - 1, d).getDay()}`);
  return `${weekday} ${labelForIsoDate(iso, todayKey, lang)}`;
}

export function groupEntriesByMonth(entries: PersonEntry[], language?: Language): EntryGroup[] {
  const newestFirst = sortNewestFirst(entries);
  const balances = runningBalances(newestFirst);
  const groups: EntryGroup[] = [];
  for (const entry of newestFirst) {
    const item = { entry, runningBalance: balances.get(entry.id) ?? 0 };
    const key = entry.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label: monthLabelForIso(entry.date, language), items: [item] });
  }
  return groups;
}

type Translate = (key: string, params?: Record<string, string | number>) => string;

export function runningBalanceWords(t: Translate, balance: number): string {
  if (balance === 0) return t('common.balance.settled');
  const amount = formatAmount(Math.abs(balance));
  return t(balance > 0 ? 'people.ledger.owesYou' : 'people.ledger.youOwe', { amount });
}

export function entryMeta(parts: (string | undefined | null)[]): string {
  return parts.filter((p) => !!p && p.trim()).join(' · ');
}
