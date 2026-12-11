import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme';
import { AppText } from '../ui';

export function SectionHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <AppText variant="subtitle" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.stackGap,
    minHeight: 48,
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  title: { flex: 1, minWidth: 0 },
});

export { styles as homeSectionHeadStyles };
