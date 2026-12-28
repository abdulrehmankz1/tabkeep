import { useT } from '../../i18n';
import { useSettingsStore } from '../../store/useSettingsStore';
import { SettingsGroup, SettingsRow, TILE_INSET } from '../settings/SettingsList';
import { ThemedSwitch } from './ThemedSwitch';

export function ReportSectionToggles() {
  const t = useT();
  const people = useSettingsStore((s) => s.reportPeople);
  const setPeople = useSettingsStore((s) => s.setReportPeople);
  const income = useSettingsStore((s) => s.reportIncome);
  const setIncome = useSettingsStore((s) => s.setReportIncome);

  return (
    <SettingsGroup title={t('export.include')} inset={TILE_INSET}>
      <SettingsRow
        icon="receipt"
        title={t('export.expenses')}
        meta={t('export.expensesMeta')}
        selected
      />
      <SettingsRow
        icon="users"
        title={t('export.people')}
        meta={t('export.peopleMeta')}
        trailing={
          <ThemedSwitch
            value={people}
            onChange={setPeople}
            label={t('export.people')}
            testID="export-people"
          />
        }
      />
      <SettingsRow
        icon="wallet"
        title={t('export.income')}
        meta={t('export.incomeMeta')}
        trailing={
          <ThemedSwitch
            value={income}
            onChange={setIncome}
            label={t('export.income')}
            testID="export-income"
          />
        }
      />
    </SettingsGroup>
  );
}
