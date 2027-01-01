import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme';
import { AppText } from '../ui/AppText';

export interface MonthFigure {
  key: string;
  label: string;
  value: string;
}

export function MonthFigures({ figures }: { figures: MonthFigure[] }) {
  return (
    <View style={styles.list}>
      {figures.map(({ key, label, value }) => (
        <View key={key} style={styles.row} accessible accessibilityLabel={`${label}, ${value}`}>
          <AppText variant="body" tone="secondary" style={styles.label}>
            {label}
          </AppText>
          <AppText variant="numeric" align="right" style={styles.value}>
            {value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.stackGap },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.stackGap },
  label: { flex: 1, minWidth: 0 },
  value: { flexShrink: 0, maxWidth: '60%' },
});
