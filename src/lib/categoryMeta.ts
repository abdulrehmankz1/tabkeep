import { IconName } from '../components/icons';

export const CATEGORY_META: Record<string, { color: string; icon: IconName }> = {
  Food: { color: '#E3B35E', icon: 'utensils' },
  Rent: { color: '#8FB3E0', icon: 'building' },
  Bills: { color: '#69CDB7', icon: 'zap' },
  Transport: { color: '#C79BDA', icon: 'truck' },
  Other: { color: '#A9B0A8', icon: 'tag' },
};

export const CATEGORY_META_LIGHT: Record<string, string> = {
  Food: '#9A6212',
  Rent: '#2F5D8A',
  Bills: '#1F7A6B',
  Transport: '#7A4E8C',
  Other: '#5E655F',
};
