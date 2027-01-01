import { StyleSheet } from 'react-native';
import { useT } from '../../i18n';
import { spacing } from '../../theme';
import { EmptyState } from '../ui/EmptyState';

export function MonthEmpty({ month }: { month: string }) {
  const t = useT();
  return (
    <EmptyState
      icon="calendar"
      title={t('people.month.emptyTitle', { month })}
      body={t('people.month.emptyBody')}
      style={styles.empty}
    />
  );
}

const styles = StyleSheet.create({
  empty: { paddingTop: spacing.xl },
});
