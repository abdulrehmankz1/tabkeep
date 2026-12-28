import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { useSettingsStore } from '../../store/useSettingsStore';
import { FactTiles } from './SpendFacts';

export const INCOME_LIST_ROUTE = '/income-list';
export const ACCOUNTS_ROUTE = '/accounts';

export interface FinanceFactsProps {
  earned: number;
  available: number;
  onOpenEarned: () => void;
  onOpenAvailable: () => void;
}

export function FinanceFacts({
  earned,
  available,
  onOpenEarned,
  onOpenAvailable,
}: FinanceFactsProps) {
  const t = useT();
  useSettingsStore((s) => s.currencyCode);
  return (
    <FactTiles
      testID="finance-fact"
      facts={[
        {
          key: 'earned',
          label: t('income.home.earned'),
          value: formatAmount(earned),
          hint: t('income.home.earnedA11y'),
          onPress: onOpenEarned,
        },
        {
          key: 'available',
          label: t('income.home.available'),
          value: formatAmount(available),
          hint: t('income.home.availableA11y'),
          onPress: onOpenAvailable,
        },
      ]}
    />
  );
}
