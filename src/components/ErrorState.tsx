import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { borderWidth, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';
import { Icon } from './icons';
import { useT } from '../i18n';

interface ErrorStateProps {
  title?: string;
  body: string;
  onRetry: () => void;
}

export function ErrorState({ title, body, onRetry }: ErrorStateProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap}>
      <View style={styles.iconCircle}>
        <Icon name="warntri" size={26} color={colors.moneyOut} strokeWidth={1.6} />
      </View>
      <Text style={styles.title}>{title ?? t('common.somethingWrong')}</Text>
      <Text style={styles.body}>{body}</Text>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
        onPress={onRetry}
      >
        <Text style={styles.retryText}>{t('common.retry')}</Text>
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
      backgroundColor: colors.moneyOutSoft,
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
    retry: {
      minHeight: 48,
      justifyContent: 'center',
      backgroundColor: colors.bgSurface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      marginTop: spacing.sm,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    retryText: {
      ...textStyles.button,
      color: colors.textPrimary,
    },
  });
