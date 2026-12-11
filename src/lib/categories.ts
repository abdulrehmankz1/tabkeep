import { type Language, t, translate } from '../i18n';
import type { IconName } from '../components/icons';
import { CATEGORY_META } from './categoryMeta';

export interface CustomCategory {
  id: string;
  name: string;
  icon: IconName;
  color: string;
  builtin?: string;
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
export const MAX_CUSTOM_CATEGORIES = 45;
export const CATEGORY_DEFAULTS_VERSION = 3;

export const DEFAULT_CATEGORIES: CustomCategory[] = BUILT_IN_CATEGORY_NAMES.map((name) => ({
  id: `default_${name.toLowerCase()}`,
  name,
  icon: CATEGORY_META[name].icon,
  color: CATEGORY_META[name].color,
  builtin: name,
}));

export const CATEGORY_ICONS: IconName[] = [
  'cart',
  'bag',
  'utensils',
  'coffee',
  'car',
  'truck',
  'fuel',
  'plane',
  'home',
  'building',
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
  { dark: '#8FB3E0', light: '#2F5D8A' },
  { dark: '#A9B0A8', light: '#5E655F' },
  { dark: '#E3B35E', light: '#9A6212' },
  { dark: '#69CDB7', light: '#1F7A6B' },
  { dark: '#C79BDA', light: '#7A4E8C' },
  { dark: '#EE97AE', light: '#A8445F' },
  { dark: '#EDA27A', light: '#B5532A' },
  { dark: '#BFCB6C', light: '#6B7A1E' },
  { dark: '#E58F8A', light: '#A5372F' },
  { dark: '#9DD08A', light: '#3F7A2E' },
  { dark: '#7FC4D6', light: '#1F6F86' },
  { dark: '#C9A58A', light: '#7A5A3A' },
];

export const FALLBACK_CATEGORY_ICON: IconName = 'tag';
export const FALLBACK_CATEGORY_COLOR = { dark: '#A9B0A8', light: '#5E655F' };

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

export function nextCategoryColor(customs: readonly { color: string }[]): string {
  const counts = new Map<string, number>(CATEGORY_PALETTE.map((p) => [p.dark, 0]));
  for (const c of customs) if (counts.has(c.color)) counts.set(c.color, (counts.get(c.color) ?? 0) + 1);
  let best = CATEGORY_PALETTE[0].dark;
  for (const p of CATEGORY_PALETTE) if ((counts.get(p.dark) ?? 0) < (counts.get(best) ?? 0)) best = p.dark;
  return best;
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
  const custom = findCustomCategory(name, customs);
  if (custom) {
    const color = themedCustomColor(custom.color, isLight);
    const key = custom.builtin && custom.name === custom.builtin ? `categories.builtin.${custom.builtin}` : undefined;
    return {
      label: key ? (language ? translate(language, key) : t(key)) : custom.name,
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
  const names: string[] = customs.map((c) => c.name);
  const extras = extra === undefined ? [] : typeof extra === 'string' ? [extra] : extra;
  for (const name of extras) {
    if (!name) continue;
    if (findCustomCategory(name, customs) === undefined && !names.includes(name)) names.push(name);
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
  const category: CustomCategory = current.builtin ? { id, name, icon, color, builtin: current.builtin } : { id, name, icon, color };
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
    const category: CustomCategory = {
      id,
      name: checked.name,
      icon: isCategoryIcon(r.icon) ? r.icon : FALLBACK_CATEGORY_ICON,
      color: isCategoryColor(r.color) ? r.color : CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1].dark,
    };
    const builtin = r.builtin;
    if (
      typeof builtin === 'string' &&
      (BUILT_IN_CATEGORY_NAMES as readonly string[]).includes(builtin) &&
      !result.some((c) => c.builtin === builtin)
    ) {
      category.builtin = builtin;
    }
    result.push(category);
  }
  return result;
}

export function seedDefaultCategories(customs: readonly CustomCategory[]): CustomCategory[] {
  const missing = DEFAULT_CATEGORIES.filter(
    (d) =>
      !customs.some((c) => c.id === d.id || c.builtin === d.builtin || categoryKey(c.name) === categoryKey(d.name)),
  ).map((d) => ({ ...d }));
  const room = Math.max(0, MAX_CUSTOM_CATEGORIES - customs.length);
  return [...missing.slice(0, room), ...customs];
}

export function withCategoryMeta<T extends { category: string; color: string; icon: IconName }>(
  expense: T,
  customs: readonly CustomCategory[],
): T {
  const meta = resolveCategory(expense.category, customs, false);
  if (expense.color === meta.chipColor && expense.icon === meta.icon) return expense;
  return { ...expense, color: meta.chipColor, icon: meta.icon };
}
