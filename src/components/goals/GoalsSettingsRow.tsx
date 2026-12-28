import { useMemo } from 'react';
import { useT } from '../../i18n';
import { goalsOverview } from '../../lib/goalMeta';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { safePush } from '../../lib/navGuard';
import { useGoalsStore } from '../../store/useGoalsStore';
import { SettingsRow } from '../settings/SettingsList';

export function goalsRowMeta(
  t: ReturnType<typeof useT>,
  activeCount: number,
  saved: number,
): string {
  if (activeCount === 0 && saved === 0) return t('goals.row.none');
  return [
    t('goals.summary.active', { count: activeCount }),
    t('goals.row.subtitle', { saved: formatAmount(saved) }),
  ].join(' · ');
}

export function GoalsSettingsRow() {
  const t = useT();
  const goals = useGoalsStore((s) => s.goals);
  const entries = useGoalsStore((s) => s.entries);
  const overview = useMemo(() => goalsOverview(goals, entries), [goals, entries]);
  const meta = goalsRowMeta(t, overview.active.length, overview.totalSaved);
  return (
    <SettingsRow
      icon="gift"
      title={t('goals.title')}
      meta={meta}
      testID="account-goals-row"
      onPress={() => {
        haptics.tap();
        safePush('/goals');
      }}
    />
  );
}
