import { useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import type { IconName } from '../icons';
import { themedAccountColor } from '../../lib/accountMeta';
import { useAccount, useDefaultAccountId } from '../../store/useAccountsStore';
import { useResolvedTheme } from '../../theme';
import { FieldChip } from '../composer/DateTimeChips';
import { AccountPickerSheet } from './AccountPickerSheet';
import { ClearAccountRow } from './ClearAccountRow';

export interface AccountPickerChipProps {
  value: string | undefined;
  onChange: (accountId: string) => void;
  title?: string;
  excludeId?: string;
  onAddAccount?: () => void;
  disabled?: boolean;
  allowEmpty?: boolean;
  describe?: (accountName: string) => string;
  emptyLabel?: string;
  clearOption?: { label: string; body?: string; onClear: () => void };
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AccountPickerChip({
  value,
  onChange,
  title,
  excludeId,
  onAddAccount,
  disabled,
  allowEmpty,
  describe = (name) => name,
  emptyLabel,
  clearOption,
  style,
  testID = 'account-picker-chip',
}: AccountPickerChipProps) {
  const t = useT();
  const light = useResolvedTheme() === 'light';
  const defaultId = useDefaultAccountId();
  const account = useAccount(allowEmpty ? value : (value ?? defaultId));
  const [open, setOpen] = useState(false);
  const label = account ? describe(account.name) : (emptyLabel ?? t('accounts.picker.choose'));
  return (
    <>
      <FieldChip
        value={label}
        icon={(account?.icon as IconName | undefined) ?? 'wallet'}
        iconColor={account ? themedAccountColor(account.color, light) : undefined}
        onPress={disabled ? undefined : () => setOpen(true)}
        accessibilityLabel={t('accounts.picker.a11y', { name: label })}
        style={style}
        testID={testID}
      />
      <AccountPickerSheet
        visible={open}
        title={title}
        selectedId={account?.id}
        excludeId={excludeId}
        onClose={() => setOpen(false)}
        onSelect={(id) => {
          setOpen(false);
          onChange(id);
        }}
        onAddAccount={
          onAddAccount
            ? () => {
                setOpen(false);
                onAddAccount();
              }
            : undefined
        }
        footer={
          clearOption && (
            <ClearAccountRow
              label={clearOption.label}
              body={clearOption.body}
              selected={!value}
              onPress={() => {
                setOpen(false);
                clearOption.onClear();
              }}
            />
          )
        }
      />
    </>
  );
}
