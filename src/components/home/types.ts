import type { IconName } from '../icons';

export interface HomeCategory {
  name: string;
  label: string;
  icon: IconName;
  color: string;
  total: number;
  pct: number;
}
