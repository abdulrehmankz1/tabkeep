import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { borderWidth, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';
import { Icon, IconName } from './icons';

interface EmptyStateProps {
  icon: IconName;
  title: string;
  body: string;
  ctaLabel: string;
  onPress: () => void;
}

export function EmptyState({ icon, title, body, ctaLabel, onPress }: EmptyStateProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap}>
      <View style={styles.iconCircle}>
        <Icon name={icon} size={28} color={colors.textSecondary} strokeWidth={1.6} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
        onPress={onPress}
      >
        <Text style={styles.ctaText}>{ctaLabel}</Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      alignItems: 'center',
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xxl + spacing.lg,
      gap: spacing.sm + 4,
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
      backgroundColor: colors.bgSurfaceAlt,
      borderWidth: borderWidth.strong,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
    },
    title: {
      ...textStyles.title,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    body: {
      ...textStyles.body,
      fontSize: 15,
      lineHeight: 20,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    pressed: {
      transform: [{ translateY: 2 }],
      boxShadow: 'none',
    },
    cta: {
      minHeight: 48,
      justifyContent: 'center',
      backgroundColor: colors.brand,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      marginTop: spacing.sm,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    ctaText: {
      ...textStyles.button,
      color: colors.onBrand,
    },
  });
