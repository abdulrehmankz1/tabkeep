import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useT } from '../../i18n';
import { CATEGORY_PALETTE } from '../../lib/categories';
import { haptics } from '../../lib/haptics';
import { GOAL_ICONS } from '../../lib/goalMeta';
import {
  borderWidth,
  minTouchTarget,
  radius,
  spacing,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { AppText } from '../ui/AppText';

export const GOAL_OPTION_COLUMNS = 6;

export function goalOptionSize(width: number, columns: number = GOAL_OPTION_COLUMNS): number {
  const cell = Math.floor((width - spacing.sm * (columns - 1)) / columns);
  return Math.max(minTouchTarget, cell);
}

export function GoalAppearancePicker({
  icon,
  color,
  onIconChange,
  onColorChange,
}: {
  icon: IconName;
  color: string;
  onIconChange: (icon: IconName) => void;
  onColorChange: (color: string) => void;
}) {
  const t = useT();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const { width: windowWidth } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const available = gridWidth > 0 ? gridWidth : windowWidth - spacing.screen * 2;
  const optionSize = goalOptionSize(available);

  return (
    <View style={styles.wrap}>
      <AppText variant="label" tone="secondary">
        {t('goals.form.icon')}
      </AppText>
      <View
        testID="goal-icon-grid"
        style={styles.grid}
        onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
      >
        {GOAL_ICONS.map((option) => {
          const active = option === icon;
          return (
            <Pressable
              key={option}
              testID={`goal-icon-${option}`}
              onPress={() => {
                haptics.select();
                onIconChange(option);
              }}
              style={[
                styles.iconOption,
                {
                  width: optionSize,
                  borderColor: colors.border,
                  backgroundColor: colors.bgSurface,
                },
                active && { borderColor: colors.textPrimary, backgroundColor: colors.textPrimary },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t('goals.form.iconA11y', { name: option })}
            >
              <Icon
                name={option}
                size={22}
                color={active ? colors.bgPrimary : colors.textPrimary}
              />
            </Pressable>
          );
        })}
      </View>

      <AppText variant="label" tone="secondary" style={styles.label}>
        {t('goals.form.colour')}
      </AppText>
      <View
        testID="goal-colour-grid"
        style={styles.grid}
        onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
      >
        {CATEGORY_PALETTE.map((option, index) => {
          const active = option.dark === color;
          const shade = light ? option.light : option.dark;
          return (
            <Pressable
              key={option.dark}
              testID={`goal-colour-${index}`}
              onPress={() => {
                haptics.select();
                onColorChange(option.dark);
              }}
              style={[styles.swatchTouch, { width: optionSize }]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t('goals.form.colourA11y', { n: index + 1 })}
            >
              <View style={[styles.swatchRing, active && { borderColor: colors.textPrimary }]}>
                <View style={[styles.swatch, { backgroundColor: shade }]}>
                  {active && (
                    <Icon name="check" size={16} color={colors.onCategory} strokeWidth={2.4} />
                  )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  label: { marginTop: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconOption: {
    minHeight: minTouchTarget,
    borderRadius: radius.input,
    borderWidth: borderWidth.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchTouch: { minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  swatchRing: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    borderWidth: borderWidth.underline,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
