import { useEffect } from 'react';
import { Linking } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { disableMonthlyReminder, enableMonthlyReminder } from '../../lib/monthlyReminder';
import { useDialogStore } from '../../store/useDialogStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { SettingsGroup, SettingsRow, TILE_INSET } from '../settings/SettingsList';
import { ThemedSwitch } from './ThemedSwitch';

export function ReminderSetting() {
  const t = useT();
  const reminder = useSettingsStore((s) => s.monthlyReminder);

  useEffect(() => {
    if (useSettingsStore.getState().monthlyReminder !== null) return;
    enableMonthlyReminder().catch((error) => console.warn('[reminder] enable failed', error));
  }, []);

  async function toggle(on: boolean) {
    haptics.select();
    try {
      if (!on) {
        await disableMonthlyReminder();
      } else if (!(await enableMonthlyReminder())) {
        useDialogStore.getState().show({
          title: t('export.reminder.offTitle'),
          message: t('export.reminder.offMsg'),
          confirmText: t('export.reminder.openSettings'),
          onConfirm: () => {
            Linking.openSettings().catch(() => {});
          },
        });
      }
    } catch (error) {
      console.error('[reminder] toggle failed', error);
    }
  }

  return (
    <SettingsGroup title={t('export.reminder.section')} inset={TILE_INSET}>
      <SettingsRow
        icon="bell"
        title={t('export.reminder.title')}
        meta={t('export.reminder.meta')}
        trailing={
          <ThemedSwitch
            value={!!reminder}
            onChange={toggle}
            label={t('export.reminder.title')}
            testID="export-reminder"
          />
        }
      />
    </SettingsGroup>
  );
}
