import { ReactElement, useMemo } from 'react';
import { StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { CustomCategory, listCategoryNames } from '../../lib/categories';
import { haptics } from '../../lib/haptics';
import { useCategoryResolver, useCustomCategories } from '../../store/useCategoriesStore';
import { useExpensesStore } from '../../store/useExpensesStore';
import { borderWidth, controlHeight, maxFontScale, radius, spacing, textStyles, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';
import { PopPressable } from '../motion/PopPressable';
import { AppText } from '../ui/AppText';
import { chunk, recentCategories } from './recentCategories';

export const TILE_MIN_HEIGHT = 80;

const TILE_COLUMNS = 3;

export interface CategoryTileProps {
  label: string;
  icon: IconName;
  selected?: boolean;
  dimmed?: boolean;
  badge?: IconName;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function CategoryTile({
  label,
  icon,
  selected = false,
  dimmed = false,
  badge,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: CategoryTileProps) {
  const colors = useTheme();
  const { fontScale } = useWindowDimensions();
  const labelHeight =
    Math.ceil(textStyles.label.lineHeight * Math.min(fontScale, maxFontScale.label));
  const fg = selected ? colors.bgPrimary : colors.textPrimary;
  return (
    <PopPressable
      popKey={selected}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      disabled={dimmed}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled: dimmed }}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: selected ? colors.textPrimary : colors.bgSurface,
          borderColor: selected ? colors.textPrimary : colors.border,
        },
        pressed && !selected && { backgroundColor: colors.bgPressed },
        pressed && styles.pressed,
        dimmed && styles.dimmed,
        style,
      ]}
    >
      <Icon name={icon} size={24} color={fg} />
      <View style={[styles.labelBox, { minHeight: labelHeight }]}>
        <AppText variant="label" color={fg} align="center" maxFontSizeMultiplier={maxFontScale.label}>
          {label}
        </AppText>
      </View>
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: colors.textPrimary, borderColor: colors.bgSurface }]}>
          <Icon name={badge} size={12} color={colors.bgPrimary} strokeWidth={2} />
        </View>
      )}
    </PopPressable>
  );
}

export function TileGrid({
  columns,
  children,
}: {
  columns: number;
  children: ReactElement[];
}) {
  return (
    <View style={styles.grid}>
      {chunk(children, columns).map((row, r) => (
        <View key={r} style={styles.gridRow}>
          {row.map((tile, i) => (
            <View key={tile.key ?? `tile-${i}`} style={styles.cell} testID="tile-cell">
              {tile}
            </View>
          ))}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View key={`pad-${i}`} style={styles.cell} testID="tile-cell" />
          ))}
        </View>
      ))}
    </View>
  );
}

export interface CategoryTabProps {
  label: string;
  selected?: boolean;
  icon?: IconName;
  accent?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function CategoryTab({
  label,
  selected = false,
  icon,
  accent = false,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
}: CategoryTabProps) {
  const colors = useTheme();
  const fg = selected ? colors.bgPrimary : colors.textPrimary;
  return (
    <PopPressable
      popKey={selected}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.tab,
        {
          backgroundColor: selected ? colors.textPrimary : accent ? 'transparent' : colors.bgSurface,
          borderColor: selected ? colors.textPrimary : accent ? colors.textSecondary : colors.border,
        },
        pressed && styles.pressed,
      ]}
    >
      {!!icon && <Icon name={icon} size={16} color={fg} />}
      <AppText variant="bodyStrong" color={fg} style={styles.tabLabel}>
        {label}
      </AppText>
    </PopPressable>
  );
}

interface CategoryTilesProps {
  value: string;
  onChange: (name: string) => void;
  onMore: () => void;
  onEdit?: (category: CustomCategory) => void;
}

export function CategoryTiles({ value, onChange, onMore, onEdit }: CategoryTilesProps) {
  const t = useT();
  const expenses = useExpensesStore((s) => s.expenses);
  const customs = useCustomCategories();
  const resolve = useCategoryResolver();
  const names = useMemo(
    () => recentCategories(expenses, value, listCategoryNames(customs, value)),
    [expenses, value, customs],
  );

  const tiles = names.map((name) => {
    const meta = resolve(name);
    const custom = meta.kind === 'custom' ? customs.find((c) => c.id === meta.id) : undefined;
    return (
      <CategoryTile
        key={name}
        label={meta.label}
        icon={meta.icon}
        selected={name === value}
        style={styles.flexTile}
        onPress={() => {
          haptics.select();
          onChange(name);
        }}
        onLongPress={custom && onEdit ? () => onEdit(custom) : undefined}
        accessibilityLabel={t('categories.categoryA11y', { name: meta.label })}
        accessibilityHint={custom && onEdit ? t('categories.editHint') : undefined}
      />
    );
  });
  tiles.push(
    <CategoryTile
      key="__more"
      label={t('expenses.more')}
      icon="grid"
      style={styles.flexTile}
      onPress={() => {
        haptics.tap();
        onMore();
      }}
      accessibilityLabel={t('categories.all')}
      accessibilityHint={t('categories.allHint')}
    />,
  );

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('categories.title')}>
      <TileGrid columns={TILE_COLUMNS}>{tiles}</TileGrid>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    minHeight: TILE_MIN_HEIGHT,
    borderRadius: radius.card,
    borderWidth: borderWidth.strong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  labelBox: { alignSelf: 'stretch', justifyContent: 'center' },
  flexTile: { flex: 1 },
  dimmed: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
  badge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: borderWidth.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { gap: spacing.sm },
  gridRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
  cell: { flex: 1, minWidth: 0, flexDirection: 'row' },
  tab: {
    minHeight: controlHeight.chip + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
  },
  tabLabel: { flexShrink: 1 },
});
