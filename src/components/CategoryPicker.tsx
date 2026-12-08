import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX,
  CATEGORY_PALETTE,
  categoryNameLength,
  CustomCategory,
  listCategoryNames,
  MAX_CUSTOM_CATEGORIES,
  ResolvedCategory,
  validateCategoryName,
} from '../lib/categories';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { formatAmount } from '../lib/money';
import { confirmDeleteCategory, saveCustomCategory } from '../store/categoryActions';
import { useCategoryResolver, useCustomCategories } from '../store/useCategoriesStore';
import {
  borderWidth,
  fontFamily,
  minTouchTarget,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useResolvedTheme,
  useTheme,
} from '../theme';
import { Icon, IconName } from './icons';

interface CategoryPickerProps {
  value: string;
  onChange: (name: string) => void;
}

type SheetState =
  | { mode: 'closed' }
  | { mode: 'grid' }
  | { mode: 'editor'; editing: CustomCategory | null; fromGrid: boolean };

const SPRING = { damping: 18, stiffness: 320, mass: 0.6 };
const OPTION_COLUMNS = 6;

interface PressableScaleProps {
  onPress: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel: string;
  accessibilityHint?: string;
  selected?: boolean;
  children: React.ReactNode;
}

function PressableScale({
  onPress,
  onLongPress,
  style,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  selected,
  children,
}: PressableScaleProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      disabled={disabled}
      onPressIn={() => {
        if (!reduceMotion) scale.set(withSpring(0.94, SPRING));
      }}
      onPressOut={() => {
        if (!reduceMotion) scale.set(withSpring(1, SPRING));
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

function CategoryChip({
  meta,
  selected,
  styles,
  colors,
}: {
  meta: Pick<ResolvedCategory, 'label' | 'icon' | 'color'>;
  selected: boolean;
  styles: ReturnType<typeof createStyles>;
  colors: ThemeColors;
}) {
  return (
    <View style={[styles.chip, selected && styles.chipSelected]}>
      <View style={[styles.chipIcon, { backgroundColor: meta.color }]}>
        <Icon name={meta.icon} size={16} color={colors.onCategory} strokeWidth={1.8} />
      </View>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
        {meta.label}
      </Text>
    </View>
  );
}

export function CategoryPicker({ value, onChange }: CategoryPickerProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const customs = useCustomCategories();
  const resolve = useCategoryResolver();
  const [sheet, setSheet] = useState<SheetState>({ mode: 'closed' });
  const [manage, setManage] = useState(false);
  const railRef = useRef<ScrollView>(null);
  const chipOffsets = useRef(new Map<string, number>());

  const names = useMemo(() => listCategoryNames(customs, value), [customs, value]);
  const canAdd = customs.length < MAX_CUSTOM_CATEGORIES;

  useEffect(() => {
    const x = chipOffsets.current.get(value);
    if (x !== undefined) railRef.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated: !reduceMotion });
  }, [value, reduceMotion]);

  function close() {
    setSheet({ mode: 'closed' });
    setManage(false);
  }

  function select(name: string) {
    haptics.select();
    onChange(name);
  }

  function openEditor(editing: CustomCategory | null, fromGrid: boolean) {
    haptics.tap();
    setSheet({ mode: 'editor', editing, fromGrid });
  }

  function customFor(name: string): CustomCategory | undefined {
    const meta = resolve(name);
    return meta.kind === 'custom' ? customs.find((c) => c.id === meta.id) : undefined;
  }

  function handleBack() {
    if (sheet.mode === 'editor' && sheet.fromGrid) {
      setSheet({ mode: 'grid' });
      return;
    }
    close();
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
        if (value === category.name) onChange('Other');
      });
    }, 250);
  }

  const columns = windowWidth < 340 ? 3 : 4;
  const tileWidth = Math.floor((windowWidth - spacing.md * 2 - spacing.sm * (columns - 1)) / columns);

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
          const custom = customFor(name);
          const selected = name === value;
          return (
            <View
              key={name}
              onLayout={(e) => {
                const x = e.nativeEvent.layout.x;
                const first = !chipOffsets.current.has(name);
                chipOffsets.current.set(name, x);
                if (first && selected) railRef.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated: false });
              }}
            >
              <PressableScale
                onPress={() => select(name)}
                onLongPress={custom ? () => openEditor(custom, false) : undefined}
                style={styles.chipTouch}
                selected={selected}
                accessibilityLabel={t('categories.categoryA11y', { name: meta.label })}
                accessibilityHint={custom ? t('categories.editHint') : undefined}
              >
                <CategoryChip meta={meta} selected={selected} styles={styles} colors={colors} />
              </PressableScale>
            </View>
          );
        })}
        {canAdd && (
          <PressableScale
            onPress={() => openEditor(null, false)}
            style={styles.chipTouch}
            accessibilityLabel={t('categories.newCategory')}
          >
            <View style={[styles.chip, styles.chipNew]}>
              <Icon name="plus" size={16} color={colors.brand} strokeWidth={2} />
              <Text style={styles.chipNewText}>{t('categories.chipNew')}</Text>
            </View>
          </PressableScale>
        )}
      </ScrollView>
      <PressableScale
        onPress={() => {
          haptics.tap();
          setSheet({ mode: 'grid' });
        }}
        style={styles.gridButton}
        accessibilityLabel={t('categories.all')}
        accessibilityHint={t('categories.allHint')}
      >
        <Icon name="grid" size={18} color={colors.textSecondary} strokeWidth={1.6} />
      </PressableScale>

      <Modal
        visible={sheet.mode !== 'closed'}
        transparent
        animationType={reduceMotion ? 'fade' : 'slide'}
        onRequestClose={handleBack}
      >
        <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.backdrop} onPress={close} accessibilityLabel={t('categories.closeSheet')} />
          <View
            style={[styles.sheet, { maxHeight: windowHeight - insets.top - spacing.lg, paddingBottom: insets.bottom + spacing.md }]}
            accessibilityViewIsModal
          >
            <View style={styles.handle} />
            {sheet.mode === 'grid' && (
              <Animated.View entering={FadeIn.duration(160)} style={styles.sheetBody}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle} accessibilityRole="header">
                    {t('categories.sheetTitle')}
                  </Text>
                  {customs.length > 0 ? (
                    <Pressable
                      onPress={() => {
                        haptics.tap();
                        setManage((m) => !m);
                      }}
                      style={styles.headerAction}
                      accessibilityRole="button"
                      accessibilityLabel={manage ? t('categories.doneA11y') : t('categories.editA11y')}
                    >
                      <Text style={styles.headerActionText}>{manage ? t('categories.done') : t('categories.edit')}</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={close}
                      style={styles.headerIconButton}
                      accessibilityRole="button"
                      accessibilityLabel={t('categories.closeSheet')}
                    >
                      <Icon name="x" size={22} color={colors.textSecondary} strokeWidth={1.6} />
                    </Pressable>
                  )}
                </View>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.grid}
                  style={styles.gridScroll}
                >
                  {names.map((name) => {
                    const meta = resolve(name);
                    const custom = customFor(name);
                    const selected = name === value;
                    const dimmed = manage && !custom;
                    return (
                      <PressableScale
                        key={name}
                        disabled={dimmed}
                        onPress={() => {
                          if (manage && custom) {
                            openEditor(custom, true);
                            return;
                          }
                          select(name);
                          close();
                        }}
                        onLongPress={custom ? () => openEditor(custom, true) : undefined}
                        style={[styles.tile, { width: tileWidth }, dimmed && styles.tileDimmed]}
                        selected={selected}
                        accessibilityLabel={manage && custom ? t('categories.editItemA11y', { name: meta.label }) : t('categories.categoryA11y', { name: meta.label })}
                        accessibilityHint={custom && !manage ? t('categories.editHint') : undefined}
                      >
                        <View style={[styles.tileRing, selected && !manage && styles.tileRingSelected]}>
                          <View style={[styles.tileIcon, { backgroundColor: meta.color }]}>
                            <Icon name={meta.icon} size={22} color={colors.onCategory} strokeWidth={1.8} />
                          </View>
                          {selected && !manage && (
                            <Animated.View entering={ZoomIn.duration(180)} style={styles.tileBadge}>
                              <Icon name="check" size={11} color={colors.onBrand} strokeWidth={3} />
                            </Animated.View>
                          )}
                          {manage && custom && (
                            <Animated.View entering={ZoomIn.duration(180)} style={styles.tileBadge}>
                              <Icon name="edit" size={10} color={colors.onBrand} strokeWidth={2.6} />
                            </Animated.View>
                          )}
                        </View>
                        <Text style={[styles.tileText, selected && styles.tileTextSelected]} numberOfLines={2}>
                          {meta.label}
                        </Text>
                      </PressableScale>
                    );
                  })}
                  {canAdd && (
                    <PressableScale
                      onPress={() => openEditor(null, true)}
                      style={[styles.tile, { width: tileWidth }]}
                      accessibilityLabel={t('categories.newCategory')}
                    >
                      <View style={styles.tileRing}>
                        <View style={[styles.tileIcon, styles.tileIconNew]}>
                          <Icon name="plus" size={22} color={colors.brand} strokeWidth={2} />
                        </View>
                      </View>
                      <Text style={[styles.tileText, styles.tileTextNew]} numberOfLines={2}>
                        {t('categories.newCategory')}
                      </Text>
                    </PressableScale>
                  )}
                </ScrollView>
                <Text style={styles.sheetHint}>
                  {customs.length > 0
                    ? t('categories.hint.manage')
                    : t('categories.hint.add')}
                </Text>
              </Animated.View>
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
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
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
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [name, setName] = useState(editing?.name ?? '');
  const [icon, setIcon] = useState<IconName>(editing?.icon ?? CATEGORY_ICONS[0]);
  const [color, setColor] = useState(() => {
    if (editing) return editing.color;
    const used = new Set(customs.map((c) => c.color));
    return (CATEGORY_PALETTE.find((p) => !used.has(p.dark)) ?? CATEGORY_PALETTE[0]).dark;
  });
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const check = useMemo(() => validateCategoryName(name, customs, editing?.id), [name, customs, editing]);
  const length = categoryNameLength(name.trim());
  const error = submitError ?? (!check.ok && check.error !== 'empty' ? check.message : null);
  const previewColor = light ? (CATEGORY_PALETTE.find((p) => p.dark === color)?.light ?? color) : color;
  const colourIndex = Math.max(0, CATEGORY_PALETTE.findIndex((p) => p.dark === color));
  const { width: windowWidth } = useWindowDimensions();
  const cell = Math.floor((windowWidth - spacing.md * 2 - spacing.sm * (OPTION_COLUMNS - 1)) / OPTION_COLUMNS);
  const optionSize = Math.max(minTouchTarget, Math.min(56, cell));
  const canSave = check.ok && !saving;

  async function handleSave() {
    if (!check.ok || saving) {
      haptics.warning();
      return;
    }
    setSaving(true);
    try {
      const result = await saveCustomCategory(editing?.id ?? null, { name: check.name, icon, color });
      if (!result.ok) {
        haptics.warning();
        setSubmitError(result.message);
        return;
      }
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
    <Animated.View entering={FadeIn.duration(160)} style={styles.sheetBody}>
      <View style={styles.sheetHeader}>
        <Pressable
          onPress={onBack}
          style={styles.headerIconButton}
          accessibilityRole="button"
          accessibilityLabel={t('categories.back')}
        >
          <Icon name="chevronleft" size={22} color={colors.textPrimary} strokeWidth={1.6} />
        </Pressable>
        <Text style={[styles.sheetTitle, styles.sheetTitleCentered]} accessibilityRole="header" numberOfLines={1}>
          {editing ? t('categories.editor.editTitle') : t('categories.editor.newTitle')}
        </Text>
        {editing ? (
          <Pressable
            onPress={() => onDelete(editing)}
            style={styles.headerIconButton}
            accessibilityRole="button"
            accessibilityLabel={t('categories.editor.deleteA11y', { name: editing.name })}
          >
            <Icon name="trash" size={20} color={colors.moneyOut} strokeWidth={1.6} />
          </Pressable>
        ) : (
          <View style={styles.headerIconButton} />
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.editorContent}
        style={styles.gridScroll}
      >
        <View
          style={styles.preview}
          accessible
          accessibilityLabel={t('categories.editor.previewA11y', { name: check.ok ? check.name : t('categories.editor.unnamed') })}
        >
          <View style={[styles.previewIcon, { backgroundColor: previewColor }]}>
            <Icon name={icon} size={18} color={colors.onCategory} strokeWidth={1.8} />
          </View>
          <View style={styles.previewText}>
            <Text style={styles.previewName} numberOfLines={1}>
              {name.trim() || t('categories.editor.previewName')}
            </Text>
            <Text style={styles.previewSub} numberOfLines={1}>
              {t('categories.editor.previewSub', { n: colourIndex + 1 })}
            </Text>
          </View>
          <Text style={styles.previewAmount} numberOfLines={1}>
            {formatAmount(125000)}
          </Text>
        </View>

        <Text style={styles.sectionLabel}>{t('categories.editor.name')}</Text>
        <View style={[styles.inputWrap, focused && styles.inputWrapFocused, !!error && styles.inputWrapError]}>
          <TextInput
            value={name}
            onChangeText={(text) => {
              setName(text);
              setSubmitError(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={t('categories.editor.namePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            style={styles.input}
            maxLength={CATEGORY_NAME_MAX * 2}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            accessibilityLabel={t('categories.editor.nameA11y')}
          />
          <Text style={[styles.counter, length > CATEGORY_NAME_MAX && styles.counterError]}>
            {length}/{CATEGORY_NAME_MAX}
          </Text>
        </View>
        <Text style={[styles.helper, !!error && styles.helperError]} accessibilityLiveRegion="polite">
          {error ??
            (editing
              ? t('categories.editor.helperRename')
              : t('categories.editor.helperNew'))}
        </Text>

        <Text style={styles.sectionLabel}>{t('categories.editor.icon')}</Text>
        <View style={styles.optionGrid}>
          {CATEGORY_ICONS.map((option) => {
            const active = option === icon;
            return (
              <PressableScale
                key={option}
                onPress={() => {
                  haptics.select();
                  setIcon(option);
                }}
                style={[styles.iconOption, { width: optionSize, height: Math.min(48, optionSize) }, active && styles.optionActive]}
                selected={active}
                accessibilityLabel={t('categories.editor.iconA11y', { name: option })}
              >
                <Icon name={option} size={22} color={active ? colors.textPrimary : colors.textSecondary} strokeWidth={1.6} />
              </PressableScale>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>{t('categories.editor.colour')}</Text>
        <View style={styles.optionGrid}>
          {CATEGORY_PALETTE.map((option, index) => {
            const active = option.dark === color;
            const shade = light ? option.light : option.dark;
            return (
              <PressableScale
                key={option.dark}
                onPress={() => {
                  haptics.select();
                  setColor(option.dark);
                }}
                style={[styles.swatchTouch, { width: optionSize, height: minTouchTarget }]}
                selected={active}
                accessibilityLabel={t('categories.editor.colourA11y', { n: index + 1 })}
              >
                <View style={[styles.swatchRing, active && styles.swatchRingActive]}>
                  <View style={[styles.swatch, { backgroundColor: shade }]}>
                    {active && (
                      <Animated.View entering={ZoomIn.duration(160)}>
                        <Icon name="check" size={16} color={colors.onCategory} strokeWidth={2.6} />
                      </Animated.View>
                    )}
                  </View>
                </View>
              </PressableScale>
            );
          })}
        </View>
      </ScrollView>

      <Pressable
        onPress={handleSave}
        disabled={!canSave}
        style={({ pressed }) => [styles.saveButton, !canSave && styles.saveButtonDisabled, pressed && styles.saveButtonPressed]}
        accessibilityRole="button"
        accessibilityLabel={editing ? t('categories.editor.saveA11yEdit') : t('categories.editor.saveA11yNew')}
        accessibilityState={{ disabled: !canSave }}
      >
        <Text style={styles.saveButtonText}>{editing ? t('categories.editor.saveChanges') : t('categories.editor.add')}</Text>
      </Pressable>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    railRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    rail: {
      flex: 1,
      marginLeft: -spacing.md,
    },
    railContent: {
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
      gap: spacing.sm,
      alignItems: 'center',
    },
    chipTouch: {
      minHeight: minTouchTarget,
      justifyContent: 'center',
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 40,
      paddingLeft: 6,
      paddingRight: 14,
      borderRadius: radius.full,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
      maxWidth: 220,
    },
    chipSelected: {
      borderColor: colors.textPrimary,
      backgroundColor: colors.raised,
      boxShadow: `inset 0 0 0 1px ${colors.textPrimary}`,
    },
    chipIcon: {
      width: 28,
      height: 28,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipText: {
      color: colors.textPrimary,
      fontSize: 14.5,
      fontFamily: fontFamily.bodyMedium,
      flexShrink: 1,
    },
    chipTextSelected: {
      fontFamily: fontFamily.bodySemiBold,
    },
    chipNew: {
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      backgroundColor: 'transparent',
      paddingLeft: 14,
    },
    chipNewText: {
      color: colors.brand,
      fontSize: 14.5,
      fontFamily: fontFamily.bodySemiBold,
    },
    gridButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.md,
      boxShadow: `0 -12px 40px -12px ${colors.shadow}`,
    },
    sheetBody: {
      flexShrink: 1,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.rule,
      alignSelf: 'center',
      marginTop: spacing.sm,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
    },
    sheetTitle: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    sheetTitleCentered: {
      flex: 1,
      textAlign: 'center',
    },
    headerAction: {
      minHeight: minTouchTarget,
      minWidth: minTouchTarget,
      paddingHorizontal: spacing.sm,
      marginRight: -spacing.sm,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    headerActionText: {
      color: colors.brand,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    headerIconButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      marginHorizontal: -10,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridScroll: {
      flexGrow: 0,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: spacing.sm,
      rowGap: spacing.sm + 4,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
    },
    tile: {
      alignItems: 'center',
      gap: 6,
      minHeight: 88,
      paddingVertical: 2,
    },
    tileDimmed: {
      opacity: 0.35,
    },
    tileRing: {
      width: 62,
      height: 62,
      borderRadius: radius.lg + 4,
      borderWidth: borderWidth.stamp,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileRingSelected: {
      borderColor: colors.textPrimary,
    },
    tileIcon: {
      width: 52,
      height: 52,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileIconNew: {
      borderWidth: borderWidth.strong,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
    },
    tileBadge: {
      position: 'absolute',
      top: -6,
      right: -6,
      width: 20,
      height: 20,
      borderRadius: radius.full,
      backgroundColor: colors.brand,
      borderWidth: borderWidth.stamp,
      borderColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 15,
      fontFamily: fontFamily.bodyMedium,
      textAlign: 'center',
    },
    tileTextSelected: {
      color: colors.textPrimary,
      fontFamily: fontFamily.bodySemiBold,
    },
    tileTextNew: {
      color: colors.brand,
      fontFamily: fontFamily.bodySemiBold,
    },
    sheetHint: {
      ...textStyles.caption,
      color: colors.textTertiary,
      textAlign: 'center',
      paddingTop: spacing.sm,
    },
    editorContent: {
      paddingBottom: spacing.sm,
    },
    preview: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      padding: spacing.sm + 4,
      borderWidth: borderWidth.hairline,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      borderRadius: radius.md,
      backgroundColor: colors.paper,
      marginTop: spacing.xs,
    },
    previewIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.chip,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewText: {
      flex: 1,
      minWidth: 0,
    },
    previewName: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    previewSub: {
      ...textStyles.caption,
      color: colors.textTertiary,
    },
    previewAmount: {
      ...textStyles.numeric,
      color: colors.textPrimary,
      alignSelf: 'stretch',
      textAlignVertical: 'center',
      paddingLeft: spacing.sm,
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      height: 48,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.paper,
      paddingHorizontal: spacing.sm + 4,
    },
    inputWrapFocused: {
      borderColor: colors.foil,
      boxShadow: `0 0 0 2px ${colors.foilSoft}`,
    },
    inputWrapError: {
      borderColor: colors.moneyOut,
    },
    input: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.bodyMedium,
      paddingVertical: spacing.sm,
    },
    counter: {
      ...textStyles.numericSmall,
      color: colors.textTertiary,
    },
    counterError: {
      color: colors.moneyOut,
    },
    helper: {
      ...textStyles.caption,
      color: colors.textTertiary,
      marginTop: 6,
      minHeight: 16,
    },
    helperError: {
      color: colors.moneyOut,
    },
    sectionLabel: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    optionGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: spacing.sm,
      rowGap: spacing.sm,
    },
    iconOption: {
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.paper,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      minHeight: minTouchTarget,
    },
    optionActive: {
      borderColor: colors.textPrimary,
      backgroundColor: colors.raised,
      boxShadow: `inset 0 0 0 1px ${colors.textPrimary}`,
    },
    swatchTouch: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchRing: {
      width: 42,
      height: 42,
      borderRadius: radius.full,
      borderWidth: borderWidth.stamp,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchRingActive: {
      borderColor: colors.textPrimary,
    },
    swatch: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveButton: {
      backgroundColor: colors.brand,
      borderRadius: radius.md,
      height: 52,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.sm,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    saveButtonPressed: {
      transform: [{ translateY: 3 }],
      boxShadow: 'none',
    },
    saveButtonDisabled: {
      opacity: 0.4,
      boxShadow: 'none',
    },
    saveButtonText: {
      ...textStyles.button,
      fontSize: 17,
      color: colors.onBrand,
    },
  });
