import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { controlHeight, spacing } from '../../theme';
import { AppText } from '../ui';

export const APP_TITLE = 'TabKeep';

export function Masthead({ label, right }: { label: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.main}>
        <AppText variant="meta" tone="tertiary">
          {label}
        </AppText>
        <AppText variant="screenTitle" accessibilityRole="header">
          {APP_TITLE}
        </AppText>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: controlHeight.header,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.stackGap,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  main: { flex: 1, minWidth: 0 },
});
