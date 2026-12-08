import { type Language, t, translate } from '../i18n';
import type { IconName } from '../components/icons';
import { CATEGORY_META, CATEGORY_META_LIGHT } from './categoryMeta';

export interface CustomCategory {
  id: string;
  name: string;
  icon: IconName;
  color: string;
}

export interface ResolvedCategory {
  label: string;
  icon: IconName;
  color: string;
  chipColor: string;
  kind: 'builtin' | 'custom' | 'unknown';
  id?: string;
}

export const BUILT_IN_CATEGORY_NAMES = ['Food', 'Rent', 'Bills', 'Transport', 'Other'] as const;
export const RESERVED_CATEGORY_NAMES = ['All'] as const;
export const CATEGORY_NAME_MAX = 20;
export const MAX_CUSTOM_CATEGORIES = 40;

export const CATEGORY_ICONS: IconName[] = [
  'cart',
  'bag',
  'utensils',
  'coffee',
  'car',
  'fuel',
  'plane',
  'home',
  'zap',
  'wifi',
  'phone',
  'health',
  'pill',
  'education',
  'gift',
  'game',
  'film',
  'dumbbell',
  'shirt',
  'paw',
  'baby',
  'wrench',
  'briefcase',
  'tag',
];

export const CATEGORY_PALETTE: { dark: string; light: string }[] = [
  { dark: '#F2726F', light: '#C4372F' },
  { dark: '#F08A4B', light: '#C2410C' },
  { dark: '#D9B92E', light: '#8A7A00' },
  { dark: '#8CC63F', light: '#4D7C0F' },
  { dark: '#4CC38A', light: '#15803D' },
  { dark: '#35B8D0', light: '#0E7490' },
  { dark: '#6BA6FF', light: '#1D5FD1' },
  { dark: '#8E8CF5', light: '#4F46E5' },
  { dark: '#C084FC', light: '#9333EA' },
  { dark: '#F27DB5', light: '#BE2D7C' },
  { dark: '#C9956B', light: '#8A5A2B' },
  { dark: '#9AA7B8', light: '#526072' },
];

export const FALLBACK_CATEGORY_ICON: IconName = 'tag';
export const FALLBACK_CATEGORY_COLOR = { dark: '#8A94A3', light: '#5A6B7D' };

export type CategoryNameError = 'empty' | 'tooLong' | 'duplicate' | 'reserved';

export type CategoryNameResult =
  | { ok: true; name: string }
  | { ok: false; error: CategoryNameError; message: string };

export type CategoryMutation =
  | { ok: true; customs: CustomCategory[]; category: CustomCategory; renamedFrom?: string }
  | { ok: false; error: CategoryNameError | 'invalid' | 'missing' | 'limit'; message: string };

export function normalizeCategoryName(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function categoryKey(name: string): string {
  return normalizeCategoryName(name).toLocaleLowerCase();
}

export function categoryNameLength(name: string): number {
  return Array.from(name).length;
}

export function validateCategoryName(
  raw: string,
  customs: readonly CustomCategory[],
  excludeId?: string,
): CategoryNameResult {
  const name = normalizeCategoryName(raw);
  if (!name) return { ok: false, error: 'empty', message: t('categories.error.empty') };
  if (categoryNameLength(name) > CATEGORY_NAME_MAX) {
    return { ok: false, error: 'tooLong', message: t('categories.error.tooLong', { max: CATEGORY_NAME_MAX + 1 }) };
  }
  const key = categoryKey(name);
  if (RESERVED_CATEGORY_NAMES.some((n) => categoryKey(n) === key)) {
    return { ok: false, error: 'reserved', message: t('categories.error.reserved', { name }) };
  }
  if (BUILT_IN_CATEGORY_NAMES.some((n) => categoryKey(n) === key)) {
    return { ok: false, error: 'duplicate', message: t('categories.error.duplicate', { name }) };
  }
  if (customs.some((c) => c.id !== excludeId && categoryKey(c.name) === key)) {
    return { ok: false, error: 'duplicate', message: t('categories.error.duplicate', { name }) };
  }
  return { ok: true, name };
}

export function isCategoryIcon(icon: unknown): icon is IconName {
  return typeof icon === 'string' && (CATEGORY_ICONS as string[]).includes(icon);
}

export function isCategoryColor(color: unknown): color is string {
  return typeof color === 'string' && CATEGORY_PALETTE.some((p) => p.dark === color);
}

function themedCustomColor(color: string, isLight: boolean): string {
  const entry = CATEGORY_PALETTE.find((p) => p.dark === color);
  if (!entry) return isLight ? FALLBACK_CATEGORY_COLOR.light : FALLBACK_CATEGORY_COLOR.dark;
  return isLight ? entry.light : entry.dark;
}

export function findCustomCategory(
  name: string,
  customs: readonly CustomCategory[],
): CustomCategory | undefined {
  const exact = customs.find((c) => c.name === name);
  if (exact) return exact;
  const key = categoryKey(name);
  return customs.find((c) => categoryKey(c.name) === key);
}

export function resolveCategory(
  name: string,
  customs: readonly CustomCategory[],
  isLight: boolean,
  language?: Language,
): ResolvedCategory {
  const builtIn = Object.prototype.hasOwnProperty.call(CATEGORY_META, name) ? CATEGORY_META[name] : undefined;
  if (builtIn) {
    return {
      label: language ? translate(language, `categories.builtin.${name}`) : t(`categories.builtin.${name}`),
      icon: builtIn.icon,
      color: isLight ? (CATEGORY_META_LIGHT[name] ?? builtIn.color) : builtIn.color,
      chipColor: builtIn.color,
      kind: 'builtin',
    };
  }
  const custom = findCustomCategory(name, customs);
  if (custom) {
    const color = themedCustomColor(custom.color, isLight);
    return {
      label: custom.name,
      icon: isCategoryIcon(custom.icon) ? custom.icon : FALLBACK_CATEGORY_ICON,
      color,
      chipColor: color,
      kind: 'custom',
      id: custom.id,
    };
  }
  const color = isLight ? FALLBACK_CATEGORY_COLOR.light : FALLBACK_CATEGORY_COLOR.dark;
  return {
    label: name || t('categories.uncategorised'),
    icon: FALLBACK_CATEGORY_ICON,
    color,
    chipColor: color,
    kind: 'unknown',
  };
}

export function listCategoryNames(customs: readonly CustomCategory[], extra?: string | readonly string[]): string[] {
  const names: string[] = [...BUILT_IN_CATEGORY_NAMES, ...customs.map((c) => c.name)];
  const extras = extra === undefined ? [] : typeof extra === 'string' ? [extra] : extra;
  for (const name of extras) {
    if (!name) continue;
    const known =
      Object.prototype.hasOwnProperty.call(CATEGORY_META, name) || findCustomCategory(name, customs) !== undefined;
    if (!known && !names.includes(name)) names.push(name);
  }
  return names;
}

export function newCategoryId(): string {
  return `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function addCustomCategory(
  customs: readonly CustomCategory[],
  input: { name: string; icon: IconName; color: string },
  makeId: () => string = newCategoryId,
): CategoryMutation {
  if (customs.length >= MAX_CUSTOM_CATEGORIES) {
    return { ok: false, error: 'limit', message: t('categories.error.limit', { max: MAX_CUSTOM_CATEGORIES }) };
  }
  const checked = validateCategoryName(input.name, customs);
  if (!checked.ok) return checked;
  if (!isCategoryIcon(input.icon) || !isCategoryColor(input.color)) {
    return { ok: false, error: 'invalid', message: t('categories.error.invalid') };
  }
  let id = makeId();
  while (customs.some((c) => c.id === id)) id = `${id}x`;
  const category: CustomCategory = { id, name: checked.name, icon: input.icon, color: input.color };
  return { ok: true, customs: [...customs, category], category };
}

export function updateCustomCategory(
  customs: readonly CustomCategory[],
  id: string,
  patch: { name?: string; icon?: IconName; color?: string },
): CategoryMutation {
  const current = customs.find((c) => c.id === id);
  if (!current) return { ok: false, error: 'missing', message: t('categories.error.missing') };
  let name = current.name;
  if (patch.name !== undefined) {
    const checked = validateCategoryName(patch.name, customs, id);
    if (!checked.ok) return checked;
    name = checked.name;
  }
  const icon = patch.icon ?? current.icon;
  const color = patch.color ?? current.color;
  if (!isCategoryIcon(icon) || !isCategoryColor(color)) {
    return { ok: false, error: 'invalid', message: t('categories.error.invalid') };
  }
  const category: CustomCategory = { id, name, icon, color };
  return {
    ok: true,
    customs: customs.map((c) => (c.id === id ? category : c)),
    category,
    renamedFrom: name !== current.name ? current.name : undefined,
  };
}

export function removeCustomCategory(customs: readonly CustomCategory[], id: string): CustomCategory[] {
  return customs.filter((c) => c.id !== id);
}

export function renameCategoryInExpenses<T extends { category: string }>(
  expenses: readonly T[],
  from: string,
  to: string,
): T[] {
  if (from === to) return [...expenses];
  return expenses.map((e) => (e.category === from ? { ...e, category: to } : e));
}

export function groupCategoryTotals(
  expenses: readonly { category: string; amount: number }[],
): { name: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const e of expenses) {
    totals.set(e.category, (totals.get(e.category) ?? 0) + Math.abs(e.amount));
  }
  return Array.from(totals.entries())
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);
}

export function sanitizeCustomCategories(data: unknown): CustomCategory[] {
  if (!Array.isArray(data)) return [];
  const result: CustomCategory[] = [];
  for (const raw of data) {
    if (result.length >= MAX_CUSTOM_CATEGORIES) break;
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.name !== 'string') continue;
    const checked = validateCategoryName(r.name, result);
    if (!checked.ok) continue;
    let id = typeof r.id === 'string' && r.id ? r.id : newCategoryId();
    while (result.some((c) => c.id === id)) id = `${id}x`;
    result.push({
      id,
      name: checked.name,
      icon: isCategoryIcon(r.icon) ? r.icon : FALLBACK_CATEGORY_ICON,
      color: isCategoryColor(r.color) ? r.color : CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1].dark,
    });
  }
  return result;
}

export function withCategoryMeta<T extends { category: string; color: string; icon: IconName }>(
  expense: T,
  customs: readonly CustomCategory[],
): T {
  const meta = resolveCategory(expense.category, customs, false);
  if (expense.color === meta.chipColor && expense.icon === meta.icon) return expense;
  return { ...expense, color: meta.chipColor, icon: meta.icon };
}
