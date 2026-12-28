import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useT } from '../../i18n';
import { ACCOUNT_ICONS } from '../../lib/accountMeta';
import { CATEGORY_PALETTE } from '../../lib/categories';
import { haptics } from '../../lib/haptics';
import {
  borderWidth,
  minTouchTarget,
  radius,
  spacing,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import { Icon, type IconName } from '../icons';
import { AppText } from '../ui/AppText';

export const APPEARANCE_COLUMNS = 6;

export function gridCellSize(width: number, columns: number = APPEARANCE_COLUMNS): number {
  const cell = Math.floor((width - spacing.sm * (columns - 1)) / columns);
  return Math.max(minTouchTarget, cell);
}

function useCellSize() {
  const { width: windowWidth } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const available = gridWidth > 0 ? gridWidth : windowWidth - spacing.screen * 2;
  return { size: gridCellSize(available), onLayout: setGridWidth };
}

export function AccountIconGrid({
  value,
  onChange,
}: {
  value: string;
  onChange: (icon: IconName) => void;
}) {
  const t = useT();
  const colors = useTheme();
  const { size, onLayout } = useCellSize();
  return (
    <View
      testID="account-icon-grid"
      style={styles.grid}
      onLayout={(e) => onLayout(e.nativeEvent.layout.width)}
    >
      {ACCOUNT_ICONS.map((option) => {
        const active = option === value;
        return (
          <Pressable
            key={option}
            testID={`account-icon-${option}`}
            onPress={() => {
              haptics.select();
              onChange(option);
            }}
            style={[
              styles.iconOption,
              { width: size, borderColor: colors.border, backgroundColor: colors.bgSurface },
              active && { borderColor: colors.textPrimary, backgroundColor: colors.textPrimary },
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t('accounts.form.iconA11y', { name: option })}
          >
            <Icon name={option} size={22} color={active ? colors.bgPrimary : colors.textPrimary} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function AccountColourGrid({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const t = useT();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const { size, onLayout } = useCellSize();
  return (
    <View
      testID="account-colour-grid"
      style={styles.grid}
      onLayout={(e) => onLayout(e.nativeEvent.layout.width)}
    >
      {CATEGORY_PALETTE.map((option, index) => {
        const active = option.dark === value;
        return (
          <Pressable
            key={option.dark}
            testID={`account-colour-${index}`}
            onPress={() => {
              haptics.select();
              onChange(option.dark);
            }}
            style={[styles.swatchTouch, { width: size }]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t('accounts.form.colourA11y', { n: index + 1 })}
          >
            <View style={[styles.swatchRing, active && { borderColor: colors.textPrimary }]}>
              <View
                style={[styles.swatch, { backgroundColor: light ? option.light : option.dark }]}
              >
                {active && (
                  <Icon name="check" size={16} color={colors.onCategory} strokeWidth={2.4} />
                )}
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FormLabel({ children }: { children: string }) {
  return (
    <AppText variant="label" tone="secondary" style={styles.label}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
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
  label: { marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
