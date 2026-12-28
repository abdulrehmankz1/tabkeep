import type { IconName } from '../components/icons';
import { type Language, t, translate } from '../i18n';
import {
  CATEGORY_PALETTE,
  CategoryMutation,
  CustomCategory,
  FALLBACK_CATEGORY_COLOR,
  FALLBACK_CATEGORY_ICON,
  addCustomCategory,
  categoryKey,
  isCategoryColor,
  isCategoryIcon,
  newCategoryId,
  removeCustomCategory,
  sanitizeCustomCategories,
  updateCustomCategory,
} from './categories';

export const INCOME_CATEGORY_NAMES = ['Salary', 'Business', 'Gift', 'Other'] as const;
export type BuiltInIncomeCategory = (typeof INCOME_CATEGORY_NAMES)[number];
export const DEFAULT_INCOME_CATEGORY: BuiltInIncomeCategory = 'Other';

export const INCOME_CATEGORY_META: Record<
  BuiltInIncomeCategory,
  { icon: IconName; color: string; light: string }
> = {
  Salary: { icon: 'briefcase', color: '#9DD08A', light: '#3F7A2E' },
  Business: { icon: 'building', color: '#8FB3E0', light: '#2F5D8A' },
  Gift: { icon: 'gift', color: '#EE97AE', light: '#A8445F' },
  Other: { icon: 'wallet', color: '#A9B0A8', light: '#5E655F' },
};

export const DEFAULT_INCOME_CATEGORIES: CustomCategory[] = INCOME_CATEGORY_NAMES.map((name) => ({
  id: `income_${name.toLowerCase()}`,
  name,
  icon: INCOME_CATEGORY_META[name].icon,
  color: INCOME_CATEGORY_META[name].color,
  builtin: name,
}));

export interface ResolvedIncomeCategory {
  name: string;
  label: string;
  icon: IconName;
  color: string;
  kind: 'builtin' | 'custom' | 'unknown';
}

export function isBuiltInIncomeCategory(name: string): name is BuiltInIncomeCategory {
  return (INCOME_CATEGORY_NAMES as readonly string[]).includes(name);
}

export function incomeCategoryLabel(name: string, language?: Language): string {
  if (!isBuiltInIncomeCategory(name)) return name;
  const key = `income.category.${name}`;
  return language ? translate(language, key) : t(key);
}

export function allIncomeCategories(customs: readonly CustomCategory[]): CustomCategory[] {
  return [...DEFAULT_INCOME_CATEGORIES, ...customs];
}

export function resolveIncomeCategory(
  name: string,
  customs: readonly CustomCategory[],
  isLight = false,
  language?: Language,
): ResolvedIncomeCategory {
  if (isBuiltInIncomeCategory(name)) {
    const meta = INCOME_CATEGORY_META[name];
    return {
      name,
      label: incomeCategoryLabel(name, language),
      icon: meta.icon,
      color: isLight ? meta.light : meta.color,
      kind: 'builtin',
    };
  }
  const key = categoryKey(name);
  const custom =
    customs.find((c) => c.name === name) ?? customs.find((c) => categoryKey(c.name) === key);
  if (custom) {
    const entry = CATEGORY_PALETTE.find((p) => p.dark === custom.color);
    const color = entry
      ? isLight
        ? entry.light
        : entry.dark
      : isLight
        ? FALLBACK_CATEGORY_COLOR.light
        : FALLBACK_CATEGORY_COLOR.dark;
    return {
      name: custom.name,
      label: custom.name,
      icon: isCategoryIcon(custom.icon) ? custom.icon : FALLBACK_CATEGORY_ICON,
      color,
      kind: 'custom',
    };
  }
  const meta = INCOME_CATEGORY_META[DEFAULT_INCOME_CATEGORY];
  return {
    name,
    label: name || incomeCategoryLabel(DEFAULT_INCOME_CATEGORY, language),
    icon: meta.icon,
    color: isLight ? meta.light : meta.color,
    kind: 'unknown',
  };
}

function withBuiltins(customs: readonly CustomCategory[]): CustomCategory[] {
  return [...DEFAULT_INCOME_CATEGORIES, ...customs];
}

const BUILTIN_IDS = new Set(DEFAULT_INCOME_CATEGORIES.map((c) => c.id));

function stripBuiltins(list: CustomCategory[]): CustomCategory[] {
  return list.filter((c) => !BUILTIN_IDS.has(c.id));
}

export function addIncomeCategory(
  customs: readonly CustomCategory[],
  input: { name: string; icon: IconName; color: string },
  makeId: () => string = newCategoryId,
): CategoryMutation {
  const result = addCustomCategory(withBuiltins(customs), input, makeId);
  if (!result.ok) return result;
  return { ...result, customs: stripBuiltins(result.customs) };
}

export function updateIncomeCategory(
  customs: readonly CustomCategory[],
  id: string,
  patch: { name?: string; icon?: IconName; color?: string },
): CategoryMutation {
  if (!customs.some((c) => c.id === id)) return updateCustomCategory(customs, id, patch);
  const result = updateCustomCategory(withBuiltins(customs), id, patch);
  if (!result.ok) return result;
  return { ...result, customs: stripBuiltins(result.customs) };
}

export function removeIncomeCategory(
  customs: readonly CustomCategory[],
  id: string,
): CustomCategory[] {
  return removeCustomCategory(customs, id);
}

export function sanitizeIncomeCategories(data: unknown): CustomCategory[] {
  const builtinKeys = new Set(INCOME_CATEGORY_NAMES.map((n) => categoryKey(n)));
  return sanitizeCustomCategories(data)
    .filter((c) => !builtinKeys.has(categoryKey(c.name)))
    .map(({ builtin: _builtin, ...c }) => ({
      ...c,
      color: isCategoryColor(c.color) ? c.color : FALLBACK_CATEGORY_COLOR.dark,
    }));
}
