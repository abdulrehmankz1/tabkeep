import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { maxFontScale, radius, spacing, textStyles, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';
import { EnterView } from '../motion/EnterView';
import { staggerDelay } from '../motion/tokens';
import { useSystemReduceMotion } from '../motion/useSystemReduceMotion';
import { ActionButton } from './ActionButton';

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  body: string;
  ctaLabel?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, title, body, ctaLabel, onPress, style }: EmptyStateProps) {
  const colors = useTheme();
  const animate = !useSystemReduceMotion();
  const rise = (index: number) => ({
    enabled: animate,
    duration: 250,
    distance: 8,
    delay: staggerDelay(index),
  });
  return (
    <View style={[styles.wrap, style]}>
      <EnterView
        style={[styles.badge, { backgroundColor: colors.bgSurfaceAlt }]}
        enabled={animate}
        duration={250}
        fromScale={0.9}
      >
        <Icon name={icon} size={28} color={colors.textSecondary} />
      </EnterView>
      <EnterView style={styles.stretch} {...rise(1)}>
        <Text
          style={[styles.title, { color: colors.textPrimary }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale.sheetTitle}
        >
          {title}
        </Text>
      </EnterView>
      <EnterView style={styles.stretch} {...rise(2)}>
        <Text
          style={[styles.body, { color: colors.textSecondary }]}
          maxFontSizeMultiplier={maxFontScale.body}
        >
          {body}
        </Text>
      </EnterView>
      {ctaLabel && onPress ? (
        <EnterView {...rise(3)}>
          <ActionButton label={ctaLabel} onPress={onPress} variant="ink" style={styles.cta} />
        </EnterView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingTop: spacing.xxl,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stretch: { alignSelf: 'stretch' },
  title: { ...textStyles.sheetTitle, marginTop: spacing.sm, textAlign: 'center' },
  body: { ...textStyles.body, textAlign: 'center' },
  cta: { marginTop: spacing.md, alignSelf: 'center' },
});
