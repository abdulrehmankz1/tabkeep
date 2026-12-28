import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { safePush } from '../../lib/navGuard';
import { useTotalAvailable } from '../../store/financeSelectors';
import { useUsableAccounts } from '../../store/useAccountsStore';
import { SettingsRow } from '../settings/SettingsList';

export function AccountsSettingsRow() {
  const t = useT();
  const count = useUsableAccounts().length;
  const available = useTotalAvailable();
  return (
    <SettingsRow
      icon="wallet"
      title={t('accounts.title')}
      meta={`${t('accounts.list.accountCount', { count })} · ${formatAmount(available)}`}
      testID="account-accounts-row"
      onPress={() => {
        haptics.tap();
        safePush('/accounts');
      }}
    />
  );
}
