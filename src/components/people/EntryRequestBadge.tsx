import { StyleSheet, View } from 'react-native';
import { spacing, ThemeColors, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';
import { AppText } from '../ui/AppText';
import { EntryRequestState } from './entryRequestState';

const ICONS: Record<EntryRequestState, IconName> = {
  pending: 'clock',
  accepted: 'check',
  rejected: 'x',
  expired: 'clock',
  stale: 'warntri',
};

function badgeColor(state: EntryRequestState, colors: ThemeColors): string {
  if (state === 'accepted') return colors.moneyIn;
  if (state === 'rejected') return colors.moneyOut;
  return colors.textSecondary;
}

interface EntryRequestBadgeProps {
  state: EntryRequestState | null;
  label: string;
  accessibilityLabel: string;
}

export function EntryRequestBadge({ state, label, accessibilityLabel }: EntryRequestBadgeProps) {
  const colors = useTheme();
  if (!state) return null;
  const color = badgeColor(state, colors);
  return (
    <View style={styles.row} testID={`entry-request-${state}`}>
      <Icon name={ICONS[state]} size={14} color={color} />
      <AppText
        variant="meta"
        color={color}
        numberOfLines={2}
        style={styles.label}
        accessibilityLabel={accessibilityLabel}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { flexShrink: 1 },
});
