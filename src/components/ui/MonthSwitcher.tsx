import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { borderWidth, maxFontScale, radius, textStyles, useTheme } from '../../theme';
import { IconButton } from './IconButton';

export interface MonthSwitcherProps {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
  prevDisabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function MonthSwitcher({
  label,
  onPrev,
  onNext,
  nextDisabled,
  prevDisabled,
  compact,
  style,
}: MonthSwitcherProps) {
  const t = useT();
  const colors = useTheme();
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.bgSurface, borderColor: colors.border },
        style,
      ]}
    >
      <IconButton
        icon="chevronleft"
        iconSize={20}
        onPress={onPrev}
        disabled={prevDisabled}
        accessibilityLabel={t('common.prevMonth')}
      />
      <Text
        style={[styles.label, compact && styles.labelCompact, { color: colors.textPrimary }]}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={maxFontScale.label}
        numberOfLines={2}
      >
        {label}
      </Text>
      <IconButton
        icon="chevronright"
        iconSize={20}
        onPress={onNext}
        disabled={nextDisabled}
        accessibilityLabel={t('common.nextMonth')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hairline,
  },
  label: { ...textStyles.bodyStrong, textAlign: 'center', minWidth: 88, flexGrow: 1, flexShrink: 1 },
  labelCompact: { flexGrow: 0 },
});
