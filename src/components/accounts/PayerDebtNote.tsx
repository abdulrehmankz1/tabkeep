import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { usePeopleStore } from '../../store/usePeopleStore';
import { AppText } from '../ui/AppText';

export interface PayerDebtNoteProps {
  personId: string;
  amount: number;
}

export function PayerDebtNote({ personId, amount }: PayerDebtNoteProps) {
  const t = useT();
  const name = usePeopleStore((s) => s.people.find((p) => p.id === personId)?.name);
  if (!name) return null;
  return (
    <AppText variant="meta" tone="secondary" numberOfLines={1} testID="payer-debt-note">
      {t('expenses.payer.youWillOwe', { name, amount: formatAmount(amount) })}
    </AppText>
  );
}
