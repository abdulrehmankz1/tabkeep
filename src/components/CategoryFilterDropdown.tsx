import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { useCategoryResolver } from '../store/useCategoriesStore';
import {
  borderWidth,
  controlHeight,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../theme';
import { Icon, IconName } from './icons';
import { BottomSheet } from './ui/BottomSheet';
import { Card } from './ui/Card';
import { IconTile } from './ui/Row';

export const ALL_CATEGORIES = 'All';

interface CategoryFilterDropdownProps {
  value: string;
  categories: readonly string[];
  onChange: (name: string) => void;
  testID?: string;
}

interface FilterOption {
  key: string;
  label: string;
  icon: IconName;
  color?: string;
}

export function CategoryFilterDropdown({
  value,
  categories,
  onChange,
  testID = 'category-filter',
}: CategoryFilterDropdownProps) {
  const t = useT();
  const colors = useTheme();
  const resolve = useCategoryResolver();
  const [open, setOpen] = useState(false);

  const allOption: FilterOption = {
    key: ALL_CATEGORIES,
    label: t('reports.history.allCategories'),
    icon: 'grid',
  };
  const options: FilterOption[] = [
    allOption,
    ...categories
      .filter((name) => name !== ALL_CATEGORIES)
      .map((name) => {
        const meta = resolve(name);
        return { key: name, label: meta.label, icon: meta.icon, color: meta.color };
      }),
  ];
  const current = options.find((o) => o.key === value) ?? allOption;
  const title = t('reports.history.filterBy');

  function pick(key: string) {
    haptics.select();
    setOpen(false);
    if (key !== value) onChange(key);
  }

  return (
    <>
      <Pressable
        onPress={() => {
          haptics.tap();
          setOpen(true);
        }}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${current.label}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.field,
          { backgroundColor: colors.bgSurface, borderColor: colors.border },
          pressed && styles.pressed,
        ]}
      >
        <Icon name={current.icon} size={18} color={current.color ?? colors.textPrimary} />
        <Text
          style={[styles.fieldLabel, { color: colors.textPrimary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.bodyStrong}
        >
          {current.label}
        </Text>
        <Icon name="chevrondown" size={18} color={colors.textSecondary} />
      </Pressable>
      <BottomSheet dismissKeyboard visible={open} title={title} onClose={() => setOpen(false)}>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} showsVerticalScrollIndicator={false}>
          <Card style={styles.card}>
            {options.map((o) => {
              const selected = o.key === current.key;
              return (
                <Pressable
                  key={o.key}
                  onPress={() => pick(o.key)}
                  testID={`${testID}-option-${o.key}`}
                  accessibilityRole="button"
                  accessibilityLabel={o.label}
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.row,
                    { paddingHorizontal: spacing.md },
                    pressed && { backgroundColor: colors.bgPressed },
                  ]}
                >
                  <IconTile icon={o.icon} color={o.color} />
                  <Text
                    style={[styles.rowLabel, { color: colors.textPrimary }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={maxFontScale.bodyMedium}
                  >
                    {o.label}
                  </Text>
                  {selected && <Icon name="check" size={20} color={colors.textPrimary} strokeWidth={2.4} />}
                </Pressable>
              );
            })}
          </Card>
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: controlHeight.input,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hairline,
  },
  fieldLabel: { ...textStyles.bodyStrong, flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  card: { marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: 60,
    paddingVertical: spacing.sm + 2,
  },
  rowLabel: { ...textStyles.bodyStrong, flex: 1, minWidth: 0 },
});
