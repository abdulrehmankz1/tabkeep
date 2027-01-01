import { useState } from 'react';
import { useT } from '../../i18n';
import { themedAccountColor } from '../../lib/accountMeta';
import { useAccount, useDefaultAccountId } from '../../store/useAccountsStore';
import { useResolvedTheme } from '../../theme';
import { FieldChip, type FieldChipProps } from '../composer/DateTimeChips';
import type { IconName } from '../icons';
import { AccountPickerSheet } from './AccountPickerSheet';
import { PayerPeopleSection } from './PayerPeopleSection';
import { usePayerName } from './usePayerName';

export interface PayerPickerChipProps {
  accountId?: string;
  personId?: string;
  onSelectAccount: (accountId: string) => void;
  onSelectPerson: (personId: string) => void;
}

type ChipFace = Pick<FieldChipProps, 'value' | 'icon' | 'iconColor' | 'accessibilityLabel'>;

export function PayerPickerChip({
  accountId,
  personId,
  onSelectAccount,
  onSelectPerson,
}: PayerPickerChipProps) {
  const t = useT();
  const light = useResolvedTheme() === 'light';
  const defaultId = useDefaultAccountId();
  const account = useAccount(accountId ?? defaultId);
  const personName = usePayerName(personId);
  const [open, setOpen] = useState(false);

  function face(): ChipFace {
    if (personName) {
      return {
        value: personName,
        icon: 'user',
        accessibilityLabel: t('expenses.payer.a11y', { name: personName }),
      };
    }
    const name = account?.name ?? t('accounts.picker.choose');
    return {
      value: name,
      icon: (account?.icon as IconName | undefined) ?? 'wallet',
      iconColor: account ? themedAccountColor(account.color, light) : undefined,
      accessibilityLabel: t('accounts.picker.a11y', { name }),
    };
  }

  function choose(select: (id: string) => void) {
    return (id: string) => {
      setOpen(false);
      select(id);
    };
  }

  return (
    <>
      <FieldChip {...face()} onPress={() => setOpen(true)} testID="account-picker-chip" />
      <AccountPickerSheet
        visible={open}
        title={t('expenses.payer.title')}
        selectedId={personId ? undefined : account?.id}
        onClose={() => setOpen(false)}
        onSelect={choose(onSelectAccount)}
        footer={<PayerPeopleSection selectedId={personId} onSelect={choose(onSelectPerson)} />}
      />
    </>
  );
}
