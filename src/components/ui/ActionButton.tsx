import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import {
  borderWidth,
  controlHeight,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { PRESS_DIM } from '../motion/tokens';

export type ActionButtonVariant = 'primary' | 'ink' | 'secondary' | 'ghost' | 'danger';
export type ActionButtonSize = 'md' | 'sm';

export interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  icon?: IconName;
  iconColor?: string;
  fill?: boolean;
  disabled?: boolean;
  loading?: boolean;
  flex?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export function buttonMinHeight(variant: ActionButtonVariant, size: ActionButtonSize): number {
  if (size === 'sm') return controlHeight.buttonSmall;
  return variant === 'primary' || variant === 'secondary' || variant === 'ink'
    ? controlHeight.button
    : controlHeight.dialogButton;
}

export function buttonColors(
  variant: ActionButtonVariant,
  colors: ThemeColors,
  state: { disabled?: boolean; fill?: boolean },
): { bg: string; fg: string; border?: string } {
  if (state.disabled) return { bg: colors.bgSurfaceAlt, fg: colors.textTertiary };
  switch (variant) {
    case 'primary':
      return { bg: colors.accent, fg: colors.onAccent };
    case 'ink':
      return { bg: colors.textPrimary, fg: colors.bgPrimary };
    case 'secondary':
      return { bg: 'transparent', fg: colors.textPrimary, border: colors.textPrimary };
    case 'danger':
      return state.fill
        ? { bg: colors.moneyOut, fg: colors.bgPrimary }
        : { bg: 'transparent', fg: colors.moneyOut };
    default:
      return { bg: 'transparent', fg: colors.textPrimary };
  }
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconColor,
  fill,
  disabled,
  loading,
  flex,
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: ActionButtonProps) {
  const colors = useTheme();
  const inactive = !!disabled || !!loading;
  const palette = buttonColors(variant, colors, { disabled, fill });
  const minHeight = buttonMinHeight(variant, size);
  const small = size === 'sm';

  return (
    <PressableScale
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      dimTo={PRESS_DIM}
      hitSlop={small ? { top: 4, bottom: 4 } : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      style={[
        styles.base,
        small && styles.small,
        { minHeight, backgroundColor: palette.bg },
        palette.border ? { borderWidth: borderWidth.strong, borderColor: palette.border } : null,
        flex && styles.flex,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.inner}>
          {!!icon && (
            <Icon
              name={icon}
              size={small ? 18 : 20}
              color={disabled ? palette.fg : (iconColor ?? palette.fg)}
            />
          )}
          <Text
            style={[styles.label, { color: palette.fg }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={maxFontScale.button}
          >
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
  },
  small: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  flex: { flex: 1 },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  label: {
    ...textStyles.button,
    textAlign: 'center',
    flexShrink: 1,
  },
});
