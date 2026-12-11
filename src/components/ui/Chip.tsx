import { Animated, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  borderWidth,
  controlHeight,
  maxFontScale,
  radius,
  spacing,
  tabularNums,
  textStyles,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { PRESS_DIM } from '../motion/tokens';
import { useSelectionProgress } from '../motion/useSelectionProgress';

export interface ChipProps {
  label: string;
  onPress?: () => void;
  selected?: boolean;
  icon?: IconName;
  iconColor?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Chip({
  label,
  onPress,
  selected = false,
  icon,
  iconColor,
  accessibilityLabel,
  style,
  testID,
}: ChipProps) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const fillProgress = useSelectionProgress(selected, undefined, true);
  const inkProgress = useSelectionProgress(selected);
  const fg = selected ? colors.bgPrimary : colors.textPrimary;
  const { textPrimary, bgPrimary } = colors;
  const ink = {
    color: inkProgress.interpolate({ inputRange: [0, 1], outputRange: [textPrimary, bgPrimary] }),
  };
  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      testID={testID}
      dimTo={PRESS_DIM}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        {
          backgroundColor: selected && reduceMotion ? colors.textPrimary : colors.bgSurface,
          borderColor: selected && reduceMotion ? colors.textPrimary : colors.border,
        },
        style,
      ]}
    >
      {!reduceMotion && (
        <Animated.View
          pointerEvents="none"
          style={[styles.fill, { backgroundColor: textPrimary, opacity: fillProgress }]}
        />
      )}
      {!!icon && (
        <Icon name={icon} size={16} color={selected ? fg : (iconColor ?? colors.textPrimary)} />
      )}
      <Animated.Text
        style={[styles.label, { color: fg }, !reduceMotion && ink]}
        maxFontSizeMultiplier={maxFontScale.label}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {label}
      </Animated.Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    minHeight: controlHeight.chip,
    paddingHorizontal: spacing.md - 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.chip,
    borderWidth: borderWidth.hairline,
  },
  fill: {
    position: 'absolute',
    top: -borderWidth.hairline,
    right: -borderWidth.hairline,
    bottom: -borderWidth.hairline,
    left: -borderWidth.hairline,
    borderRadius: radius.chip,
  },
  label: { ...textStyles.label, ...tabularNums },
});
