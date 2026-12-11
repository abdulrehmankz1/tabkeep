import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX,
  CATEGORY_PALETTE,
  nextCategoryColor,
  categoryNameLength,
  CustomCategory,
  listCategoryNames,
  MAX_CUSTOM_CATEGORIES,
  validateCategoryName,
} from '../lib/categories';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { confirmDeleteCategory, saveCustomCategory } from '../store/categoryActions';
import {
  useCategoriesStore,
  useCategoryResolver,
  useCustomCategories,
} from '../store/useCategoriesStore';
import {
  borderWidth,
  controlHeight,
  minTouchTarget,
  radius,
  spacing,
  useResolvedTheme,
  useTheme,
} from '../theme';
import { CategoryTab, CategoryTile, TileGrid } from './composer/CategoryTiles';
import { Icon, IconName } from './icons';
import { ActionButton } from './ui/ActionButton';
import { AppText } from './ui/AppText';
import { BottomSheet } from './ui/BottomSheet';
import { IconButton } from './ui/IconButton';
import { TextField } from './ui/TextField';

export type CategorySheetState =
  | { mode: 'closed' }
  | { mode: 'grid' }
  | { mode: 'editor'; editing: CustomCategory | null; fromGrid: boolean };

const OPTION_COLUMNS = 6;

interface CategoryPickerProps {
  value: string;
  onChange: (name: string) => void;
}

export function CategoryPicker({ value, onChange }: CategoryPickerProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const customs = useCustomCategories();
  const resolve = useCategoryResolver();
  const [sheet, setSheet] = useState<CategorySheetState>({ mode: 'closed' });
  const railRef = useRef<ScrollView>(null);
  const chipOffsets = useRef(new Map<string, number>());

  const names = useMemo(() => listCategoryNames(customs, value), [customs, value]);
  const canAdd = customs.length < MAX_CUSTOM_CATEGORIES;

  useEffect(() => {
    const x = chipOffsets.current.get(value);
    if (x !== undefined)
      railRef.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated: !reduceMotion });
  }, [value, reduceMotion]);

  return (
    <View style={styles.railRow}>
      <ScrollView
        ref={railRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.railContent}
        style={styles.rail}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('categories.title')}
      >
        {names.map((name) => {
          const meta = resolve(name);
          const selected = name === value;
          return (
            <View
              key={name}
              onLayout={(e) => {
                const x = e.nativeEvent.layout.x;
                const first = !chipOffsets.current.has(name);
                chipOffsets.current.set(name, x);
                if (first && selected)
                  railRef.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated: false });
              }}
            >
              <CategoryTab
                label={meta.label}
                selected={selected}
                accessibilityLabel={t('categories.categoryA11y', { name: meta.label })}
                onPress={() => {
                  haptics.select();
                  onChange(name);
                }}
              />
            </View>
          );
        })}
        {canAdd && (
          <CategoryTab
            icon="plus"
            accent
            label={t('categories.chipNew')}
            accessibilityLabel={t('categories.newCategory')}
            onPress={() => {
              haptics.tap();
              setSheet({ mode: 'editor', editing: null, fromGrid: false });
            }}
          />
        )}
      </ScrollView>
      <IconButton
        icon="grid"
        iconSize={20}
        accessibilityLabel={t('categories.all')}
        accessibilityHint={t('categories.allHint')}
        onPress={() => {
          haptics.tap();
          setSheet({ mode: 'grid' });
        }}
      />
      <CategoryGridSheet sheet={sheet} onSheetChange={setSheet} value={value} onChange={onChange} />
    </View>
  );
}

interface CategoryGridSheetProps {
  sheet: CategorySheetState;
  onSheetChange: (sheet: CategorySheetState) => void;
  value: string;
  onChange: (name: string) => void;
}

export function CategoryGridSheet({
  sheet,
  onSheetChange,
  value,
  onChange,
}: CategoryGridSheetProps) {
  const t = useT();
  const colors = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const customs = useCustomCategories();
  const resolve = useCategoryResolver();
  const [manage, setManage] = useState(false);
  const names = useMemo(() => listCategoryNames(customs, value), [customs, value]);
  const canAdd = customs.length < MAX_CUSTOM_CATEGORIES;
  const columns = windowWidth < 360 ? 3 : 4;

  function close() {
    setManage(false);
    onSheetChange({ mode: 'closed' });
  }

  function handleBack() {
    if (sheet.mode === 'editor' && sheet.fromGrid) {
      onSheetChange({ mode: 'grid' });
      return;
    }
    close();
  }

  function openEditor(editing: CustomCategory | null) {
    haptics.tap();
    onSheetChange({ mode: 'editor', editing, fromGrid: true });
  }

  function customFor(name: string): CustomCategory | undefined {
    const meta = resolve(name);
    return meta.kind === 'custom' ? customs.find((c) => c.id === meta.id) : undefined;
  }

  function handleSaved(category: CustomCategory, previousName: string | null) {
    haptics.success();
    if (previousName === null || previousName === value) onChange(category.name);
    close();
  }

  function handleDelete(category: CustomCategory) {
    close();
    setTimeout(() => {
      confirmDeleteCategory(category, () => {
        if (value === category.name)
          onChange(useCategoriesStore.getState().customs[0]?.name ?? 'Other');
      });
    }, 250);
  }

  const tiles = names.map((name) => {
    const meta = resolve(name);
    const custom = customFor(name);
    const selected = name === value;
    const dimmed = manage && !custom;
    return (
      <CategoryTile
        key={name}
        label={meta.label}
        icon={meta.icon}
        selected={selected && !manage}
        dimmed={dimmed}
        badge={manage && custom ? 'edit' : undefined}
        style={styles.flexTile}
        onPress={() => {
          if (manage && custom) {
            openEditor(custom);
            return;
          }
          haptics.select();
          onChange(name);
          close();
        }}
        onLongPress={custom ? () => openEditor(custom) : undefined}
        accessibilityLabel={
          manage && custom
            ? t('categories.editItemA11y', { name: meta.label })
            : t('categories.categoryA11y', { name: meta.label })
        }
        accessibilityHint={custom && !manage ? t('categories.editHint') : undefined}
      />
    );
  });
  if (canAdd) {
    tiles.push(
      <CategoryTile
        key="__new"
        label={t('categories.newCategory')}
        icon="plus"
        style={styles.flexTile}
        onPress={() => openEditor(null)}
      />,
    );
  }

  return (
    <BottomSheet visible={sheet.mode !== 'closed'} onClose={handleBack}>
      {sheet.mode === 'grid' && (
        <View style={styles.body}>
          <View style={styles.header}>
            <AppText variant="sheetTitle" accessibilityRole="header" style={styles.headerTitle}>
              {t('categories.sheetTitle')}
            </AppText>
            {customs.length > 0 ? (
              <ActionButton
                variant="ghost"
                size="sm"
                label={manage ? t('categories.done') : t('categories.edit')}
                accessibilityLabel={manage ? t('categories.doneA11y') : t('categories.editA11y')}
                onPress={() => {
                  haptics.tap();
                  setManage((m) => !m);
                }}
              />
            ) : (
              <IconButton
                icon="x"
                accessibilityLabel={t('categories.closeSheet')}
                onPress={close}
              />
            )}
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
          >
            <TileGrid columns={columns}>{tiles}</TileGrid>
          </ScrollView>
          <AppText variant="caption" color={colors.textSecondary} align="center">
            {customs.length > 0 ? t('categories.hint.manage') : t('categories.hint.add')}
          </AppText>
        </View>
      )}
      {sheet.mode === 'editor' && (
        <CategoryEditor
          key={sheet.editing?.id ?? 'new'}
          editing={sheet.editing}
          customs={customs}
          onBack={handleBack}
          onSaved={handleSaved}
          onDelete={handleDelete}
        />
      )}
    </BottomSheet>
  );
}

interface CategoryEditorProps {
  editing: CustomCategory | null;
  customs: CustomCategory[];
  onBack: () => void;
  onSaved: (category: CustomCategory, previousName: string | null) => void;
  onDelete: (category: CustomCategory) => void;
}

function CategoryEditor({ editing, customs, onBack, onSaved, onDelete }: CategoryEditorProps) {
  const t = useT();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const [name, setName] = useState(editing?.name ?? '');
  const [icon, setIcon] = useState<IconName>(editing?.icon ?? CATEGORY_ICONS[0]);
  const [color, setColor] = useState(() => editing?.color ?? nextCategoryColor(customs));
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const check = useMemo(
    () => validateCategoryName(name, customs, editing?.id),
    [name, customs, editing],
  );
  const length = categoryNameLength(name.trim());
  const error =
    submitError ??
    (!saved && !saving && !check.ok && check.error !== 'empty' ? check.message : null);
  const previewColor = light
    ? (CATEGORY_PALETTE.find((p) => p.dark === color)?.light ?? color)
    : color;
  const colourIndex = Math.max(
    0,
    CATEGORY_PALETTE.findIndex((p) => p.dark === color),
  );
  const { width: windowWidth } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const available = gridWidth > 0 ? gridWidth : windowWidth - spacing.screen * 2;
  const cell = Math.floor((available - spacing.sm * (OPTION_COLUMNS - 1)) / OPTION_COLUMNS);
  const optionSize = Math.max(minTouchTarget, cell);

  async function handleSave() {
    if (!check.ok || saving) {
      haptics.warning();
      return;
    }
    setSaving(true);
    try {
      const result = await saveCustomCategory(editing?.id ?? null, {
        name: check.name,
        icon,
        color,
      });
      if (!result.ok) {
        haptics.warning();
        setSubmitError(result.message);
        return;
      }
      setSaved(true);
      onSaved(result.category, editing ? editing.name : null);
    } catch (e) {
      console.error('[categories] save failed', e);
      haptics.warning();
      setSubmitError(t('categories.editor.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.body}>
      <View style={[styles.header, styles.editorHeader]}>
        <IconButton icon="chevronleft" accessibilityLabel={t('categories.back')} onPress={onBack} />
        <AppText
          variant="sheetTitle"
          accessibilityRole="header"
          numberOfLines={1}
          align="center"
          style={styles.headerTitle}
        >
          {editing ? t('categories.editor.editTitle') : t('categories.editor.newTitle')}
        </AppText>
        {editing ? (
          <IconButton
            icon="trash"
            color={colors.moneyOut}
            accessibilityLabel={t('categories.editor.deleteA11y', { name: editing.name })}
            onPress={() => onDelete(editing)}
          />
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={styles.editorContent}
      >
        <View style={[styles.previewBox, { backgroundColor: colors.bgSurfaceAlt }]}>
          <View
            style={styles.preview}
            accessible
            accessibilityLabel={t('categories.editor.previewA11y', {
              name: check.ok ? check.name : t('categories.editor.unnamed'),
            })}
          >
            <View style={[styles.previewIcon, { backgroundColor: previewColor }]}>
              <Icon name={icon} size={20} color={colors.onCategory} />
            </View>
            <View style={styles.previewText}>
              <AppText
                variant="title"
                numberOfLines={1}
                ellipsizeMode="tail"
                style={styles.previewName}
              >
                {name.trim() || t('categories.editor.previewName')}
              </AppText>
              <AppText variant="meta" tone="tertiary" numberOfLines={1} ellipsizeMode="tail">
                {t('categories.editor.previewSub', { n: colourIndex + 1 })}
              </AppText>
            </View>
          </View>
        </View>

        <TextField
          label={t('categories.editor.name')}
          value={name}
          onChangeText={(text) => {
            setName(text);
            setSubmitError(null);
          }}
          placeholder={t('categories.editor.namePlaceholder')}
          maxLength={CATEGORY_NAME_MAX * 2}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel={t('categories.editor.nameA11y')}
          error={error ?? undefined}
          trailing={
            <AppText
              variant="numericSmall"
              color={length > CATEGORY_NAME_MAX ? colors.moneyOut : colors.textTertiary}
              style={styles.counter}
            >
              {length}/{CATEGORY_NAME_MAX}
            </AppText>
          }
        />
        {!error && (
          <AppText variant="caption" tone="secondary">
            {editing ? t('categories.editor.helperRename') : t('categories.editor.helperNew')}
          </AppText>
        )}

        <AppText variant="label" tone="secondary" style={styles.sectionLabel}>
          {t('categories.editor.icon')}
        </AppText>
        <View style={styles.optionGrid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          {CATEGORY_ICONS.map((option) => {
            const active = option === icon;
            return (
              <Pressable
                key={option}
                onPress={() => {
                  haptics.select();
                  setIcon(option);
                }}
                style={[
                  styles.iconOption,
                  {
                    width: optionSize,
                    borderColor: colors.border,
                    backgroundColor: colors.bgSurface,
                  },
                  active && {
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.textPrimary,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t('categories.editor.iconA11y', { name: option })}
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

        <AppText variant="label" tone="secondary" style={styles.sectionLabel}>
          {t('categories.editor.colour')}
        </AppText>
        <View style={styles.optionGrid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          {CATEGORY_PALETTE.map((option, index) => {
            const active = option.dark === color;
            const shade = light ? option.light : option.dark;
            return (
              <Pressable
                key={option.dark}
                onPress={() => {
                  haptics.select();
                  setColor(option.dark);
                }}
                style={[styles.swatchTouch, { width: optionSize }]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t('categories.editor.colourA11y', { n: index + 1 })}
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
      </ScrollView>

      <ActionButton
        label={editing ? t('categories.editor.saveChanges') : t('categories.editor.add')}
        accessibilityLabel={
          editing ? t('categories.editor.saveA11yEdit') : t('categories.editor.saveA11yNew')
        }
        onPress={handleSave}
        disabled={!check.ok}
        loading={saving}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  railRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rail: {
    flex: 1,
  },
  railContent: {
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs + 2,
    gap: spacing.sm,
    alignItems: 'center',
  },
  body: {
    flexShrink: 1,
    gap: spacing.stackGap,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: controlHeight.iconButton,
    gap: spacing.sm,
  },
  editorHeader: {
    marginHorizontal: -spacing.sm,
  },
  headerTitle: {
    flex: 1,
  },
  headerSpacer: {
    width: controlHeight.iconButton,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingVertical: spacing.xs,
  },
  flexTile: {
    flex: 1,
  },
  editorContent: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  previewBox: {
    borderRadius: radius.card,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minWidth: 0,
  },
  previewName: {
    lineHeight: undefined,
    flexShrink: 1,
  },
  previewIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewText: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
    gap: 2,
  },
  counter: {
    marginRight: spacing.sm,
  },
  sectionLabel: {
    marginTop: spacing.sm,
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconOption: {
    minHeight: minTouchTarget,
    borderRadius: radius.input,
    borderWidth: borderWidth.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchTouch: {
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
