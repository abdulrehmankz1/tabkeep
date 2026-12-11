import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { borderWidth, controlHeight, radius, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { PRESS_SCALE_ICON } from '../motion/tokens';

export interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  size?: number;
  iconSize?: number;
  color?: string;
  outline?: boolean;
  filled?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  size = controlHeight.iconButton,
  iconSize = 22,
  color,
  outline,
  filled,
  disabled,
  accessibilityHint,
  style,
  testID,
}: IconButtonProps) {
  const colors = useTheme();
  const slop = Math.max(0, Math.ceil((48 - size) / 2));
  return (
    <PressableScale
      scaleTo={PRESS_SCALE_ICON}
      dimTo={0.5}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      hitSlop={slop ? { top: slop, bottom: slop, left: slop, right: slop } : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        styles.base,
        { width: size, height: size },
        outline && { borderWidth: borderWidth.strong, borderColor: colors.textTertiary },
        filled && { backgroundColor: colors.bgSurfaceAlt },
        style,
      ]}
    >
      <Icon
        name={icon}
        size={iconSize}
        color={disabled ? colors.textTertiary : (color ?? colors.textPrimary)}
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
