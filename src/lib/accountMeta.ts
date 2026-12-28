import type { IconName } from '../components/icons';
import { CATEGORY_PALETTE } from './categories';

export type AccountKind = 'cash' | 'bank' | 'wallet' | 'savings' | 'other';

export const ACCOUNT_KINDS: AccountKind[] = ['cash', 'bank', 'wallet', 'savings', 'other'];
export const ACCOUNT_NAME_MAX_LENGTH = 30;
export const MAX_ACCOUNTS = 20;
export const PRIMARY_ACCOUNT_ID = 'primary';
export const PRIMARY_ACCOUNT_NAME = 'Primary';

export const ACCOUNT_KIND_META: Record<AccountKind, { icon: IconName; color: string }> = {
  cash: { icon: 'currency', color: '#9DD08A' },
  bank: { icon: 'building', color: '#8FB3E0' },
  wallet: { icon: 'phone', color: '#C79BDA' },
  savings: { icon: 'lock', color: '#E3B35E' },
  other: { icon: 'wallet', color: '#A9B0A8' },
};

export const ACCOUNT_ICONS: IconName[] = [
  'wallet',
  'currency',
  'building',
  'phone',
  'lock',
  'briefcase',
  'home',
  'gift',
  'cart',
  'bag',
  'car',
  'education',
  'health',
  'plane',
  'tag',
  'grid',
];

export function isAccountKind(value: unknown): value is AccountKind {
  return typeof value === 'string' && (ACCOUNT_KINDS as string[]).includes(value);
}

export function accountKindOrOther(value: unknown): AccountKind {
  return isAccountKind(value) ? value : 'other';
}

export function accountIconOrDefault(icon: unknown, kind: AccountKind): IconName {
  return typeof icon === 'string' && (ACCOUNT_ICONS as string[]).includes(icon)
    ? (icon as IconName)
    : ACCOUNT_KIND_META[kind].icon;
}

export function accountColorOrDefault(color: unknown, kind: AccountKind): string {
  return typeof color === 'string' && CATEGORY_PALETTE.some((p) => p.dark === color)
    ? color
    : ACCOUNT_KIND_META[kind].color;
}

export function themedAccountColor(color: string, isLight: boolean): string {
  const entry = CATEGORY_PALETTE.find((p) => p.dark === color);
  if (!entry) return isLight ? '#5E655F' : '#A9B0A8';
  return isLight ? entry.light : entry.dark;
}

export type AccountNameError = 'empty' | 'tooLong' | 'duplicate';

export function cleanAccountName(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

export function validateAccountName(
  raw: unknown,
  existing: readonly { id: string; name: string; deletedAt?: number }[],
  selfId?: string,
): AccountNameError | null {
  const name = cleanAccountName(raw);
  if (!name) return 'empty';
  if (Array.from(name).length > ACCOUNT_NAME_MAX_LENGTH) return 'tooLong';
  const key = name.toLocaleLowerCase();
  if (existing.some((a) => a.id !== selfId && !a.deletedAt && a.name.toLocaleLowerCase() === key))
    return 'duplicate';
  return null;
}
