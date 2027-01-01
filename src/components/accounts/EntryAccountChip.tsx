import { StyleProp, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { AccountPickerChip } from './AccountPickerChip';

export interface EntryAccountChipProps {
  direction: 'gave' | 'received';
  value: string | null | undefined;
  onChange: (accountId: string | null) => void;
  style?: StyleProp<ViewStyle>;
}

export function EntryAccountChip({ direction, value, onChange, style }: EntryAccountChipProps) {
  const t = useT();
  const describe = (name: string) => t(`expenses.tx.account.${direction}`, { name });
  return (
    <AccountPickerChip
      allowEmpty
      value={value ?? undefined}
      onChange={onChange}
      title={t(`expenses.tx.account.${direction}Title`)}
      describe={describe}
      emptyLabel={
        value ? describe(t('accounts.activity.deletedAccount')) : t('expenses.tx.account.none')
      }
      clearOption={{
        label: t('expenses.tx.account.clear'),
        body: t('expenses.tx.account.clearBody'),
        onClear: () => onChange(null),
      }}
      style={style}
      testID="entry-account-chip"
    />
  );
}
