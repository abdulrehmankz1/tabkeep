import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { borderWidth, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface TactileButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function TactileButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  accessibilityLabel,
  accessibilityHint,
}: TactileButtonProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const inactive = disabled || loading;
  const mutedPrimary = !!disabled && !loading && variant === 'primary';
  const fg = mutedPrimary
    ? colors.textTertiary
    : variant === 'primary' ? colors.onBrand : variant === 'danger' ? colors.moneyOut : variant === 'ghost' ? colors.brand : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && !inactive && styles.pressed,
        disabled && !loading && (mutedPrimary ? styles.disabledPrimary : styles.disabled),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.inner}>
          {!!icon && <Icon name={icon} size={18} color={fg} />}
          <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    base: {
      minHeight: 52,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
    },
    primary: {
      backgroundColor: colors.brand,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    secondary: {
      minHeight: 48,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    danger: {
      minHeight: 48,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    ghost: {
      minHeight: 48,
      borderWidth: borderWidth.strong,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
    },
    pressed: {
      transform: [{ translateY: 3 }],
      boxShadow: 'none',
    },
    disabled: {
      opacity: 0.4,
      boxShadow: 'none',
    },
    disabledPrimary: {
      backgroundColor: colors.raised,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      boxShadow: 'none',
    },
    inner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    text: {
      ...textStyles.button,
    },
  });
