import { StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { borderWidth, spacing, useTheme } from '../../theme';
import { Icon } from '../icons';
import { AppText } from '../ui/AppText';

export function PersonEmptyTimeline() {
  const t = useT();
  const colors = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={[styles.circle, { borderColor: colors.border }]}>
        <Icon name="receipt" size={24} color={colors.textTertiary} />
      </View>
      <AppText variant="caption" tone="secondary" align="center" style={styles.text}>
        {t('people.emptyTimeline.caption')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm + 4, paddingVertical: spacing.xl },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: borderWidth.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { maxWidth: 280 },
});
