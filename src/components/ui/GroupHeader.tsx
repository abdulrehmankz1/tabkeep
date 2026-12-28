import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import {
  fontFamily,
  maxFontScale,
  minTouchTarget,
  spacing,
  tabularNums,
  textStyles,
  useTheme,
} from '../../theme';

export interface GroupHeaderProps {
  title: string;
  right?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  variant?: 'section' | 'day';
  total?: string;
  accessibilityLabel?: string;
  testID?: string;
}

export function GroupHeader({
  title,
  right,
  actionLabel,
  onAction,
  style,
  variant = 'section',
  total,
  accessibilityLabel,
  testID,
}: GroupHeaderProps) {
  const colors = useTheme();
  if (variant === 'day') {
    return (
      <View
        testID={testID}
        style={[styles.dayRow, style]}
        accessible
        accessibilityRole="header"
        accessibilityLabel={accessibilityLabel ?? (total ? `${title}, ${total}` : title)}
      >
        <Text
          style={[styles.dayTitle, { color: colors.textSecondary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.label}
        >
          {title}
        </Text>
        {total ? (
          <Text
            style={[styles.dayTotal, { color: colors.textSecondary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.numericSmall}
          >
            {total}
          </Text>
        ) : null}
        {right}
      </View>
    );
  }
  return (
    <View testID={testID} style={[styles.row, style]}>
      <Text
        style={[styles.title, { color: colors.textPrimary }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.subtitle}
      >
        {title}
      </Text>
      {right}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            style={[styles.actionText, { color: colors.textSecondary }]}
            maxFontSizeMultiplier={maxFontScale.label}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const groupHeaderStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.xs,
  },
  title: { ...textStyles.subtitle, fontFamily: fontFamily.bold, flex: 1, paddingVertical: spacing.sm },
  action: {
    minHeight: minTouchTarget - 8,
    minWidth: minTouchTarget,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  pressed: { opacity: 0.6 },
  actionText: { ...textStyles.label, textDecorationLine: 'underline' },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.stackGap,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
  },
  dayTitle: { ...textStyles.label, flex: 1, minWidth: 0 },
  dayTotal: { ...textStyles.numericSmall, ...tabularNums, flexShrink: 0 },
});

const styles = groupHeaderStyles;
