import { IconName } from '../components/icons';

export const CATEGORY_META: Record<string, { color: string; icon: IconName }> = {
  Food: { color: '#EBB04E', icon: 'coffee' },
  Rent: { color: '#8DB4F2', icon: 'building' },
  Bills: { color: '#5FCBB4', icon: 'zap' },
  Transport: { color: '#D99AEA', icon: 'truck' },
  Other: { color: '#A8A6BE', icon: 'zap' },
};

export const CATEGORY_META_LIGHT: Record<string, string> = {
  Food: '#A3620B',
  Rent: '#2B5FA8',
  Bills: '#17786A',
  Transport: '#8A3FA0',
  Other: '#62607A',
};
