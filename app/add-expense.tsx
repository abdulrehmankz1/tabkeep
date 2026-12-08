import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryPicker } from '../src/components/CategoryPicker';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { Icon } from '../src/components/icons';
import { NumericKeypad } from '../src/components/NumericKeypad';
import { TimePickerSheet } from '../src/components/TimePickerSheet';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { formatDisplayDate, formatDisplayTime } from '../src/lib/dateGroup';
import { useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { showSaveError } from '../src/lib/saveError';
import { useCategoryResolver } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import {
  borderWidth,
  fontFamily,
  minTouchTarget,
  motion,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../src/theme';
import { safeBack } from '../src/lib/navGuard';

const DEFAULT_CATEGORY = 'Food';

const STAMP = new Keyframe({
  0: { opacity: 0, transform: [{ rotate: '-4deg' }, { scale: 1.5 }] },
  60: { opacity: 1, transform: [{ rotate: '-4deg' }, { scale: 0.96 }] },
  100: { opacity: 1, transform: [{ rotate: '-4deg' }, { scale: 1 }] },
}).duration(motion.stamp);

export default function AddExpense() {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const resolveCategory = useCategoryResolver();
  const { id, amount: amountParam } = useLocalSearchParams<{ id?: string; amount?: string }>();
  const editing = useExpensesStore((s) => (id ? s.expenses.find((e) => e.id === id) : undefined));
  const isEdit = !!id && !!editing;
  const [expression, setExpression] = useState(() => {
    if (editing) return paisasToRaw(editing.amount);
    return amountParam && /^\d{1,10}(\.\d{1,2})?$/.test(amountParam) ? amountParam : '';
  });
  const [category, setCategory] = useState(() => editing?.category || DEFAULT_CATEGORY);
  const [note, setNote] = useState(() => (editing ? editing.note : ''));
  const [date, setDate] = useState(() =>
    editing?.occurredAt !== undefined ? new Date(editing.occurredAt) : new Date(),
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [stamp, setStamp] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const addExpense = useExpensesStore((s) => s.addExpense);
  const updateExpense = useExpensesStore((s) => s.updateExpense);
  const compact = windowHeight < 720;

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  function handleKeyPress(key: string) {
    setExpression((prev) => applyExpressionKey(prev, key));
  }

  async function handleSave() {
    if (submittingRef.current) return;
    if (!resolution.ok) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    const amount = resolution.paisas;
    submittingRef.current = true;
    try {
      const trimmedNote = note.trim();
      const noteIsAuto = !trimmedNote || (!!editing && trimmedNote === editing.note.trim() && editing.note.trim() === editing.category);
      const finalNote = noteIsAuto ? category : trimmedNote;
      if (isEdit && id) {
        await updateExpense(id, {
          note: finalNote,
          amount: -amount,
          category,
          occurredAt: date,
        });
      } else {
        await addExpense({
          note: finalNote,
          amount: -amount,
          category,
          occurredAt: date,
          source: 'manual',
        });
      }
      haptics.success();
      setStamp(
        t(isEdit ? 'expenses.stamp.updated' : 'expenses.stamp.entered', {
          amount: formatAmount(amount),
          category: resolveCategory(category).label,
        }),
      );
      safeBack();
    } catch (error) {
      submittingRef.current = false;
      showSaveError('expense', error);
    }
  }

  const keyHeight = compact ? 44 : 52;
  const canSave = resolution.ok;

  return (
    <KeyboardAvoidingView
      style={styles.overlay}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Pressable style={styles.overlayBackdrop} onPress={() => safeBack()} accessibilityLabel={t('expenses.close')} />
      <View
        style={[styles.sheet, { maxHeight: windowHeight - insets.top - spacing.sm }]}
        accessibilityViewIsModal
      >
        <View style={styles.handle} />
        <View style={[styles.header, compact && styles.headerCompact]}>
          <Text style={styles.sheetTitle} accessibilityRole="header" numberOfLines={1}>
            {isEdit ? t('expenses.edit.title') : t('expenses.add.title')}
          </Text>
          <Pressable
            onPress={() => safeBack()}
            style={({ pressed }) => [styles.closeButton, pressed && styles.closeButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel={t('expenses.close')}
          >
            <Icon name="x" size={22} color={colors.textSecondary} strokeWidth={1.6} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.fieldsScroll}
          contentContainerStyle={styles.fields}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <ExpressionAmount expression={expression} shakeKey={shakeKey} compact={compact} />

          <View style={[styles.fieldBlock, compact && styles.fieldBlockCompact]}>
            {!compact && <Text style={styles.label}>{t('categories.title')}</Text>}
            <CategoryPicker value={category} onChange={setCategory} />

            <View style={styles.dateTimeRow}>
              <Pressable
                style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
                onPress={() => {
                  haptics.tap();
                  setShowDatePicker(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('expenses.dateA11y', { value: formatDisplayDate(date) })}
                accessibilityHint={t('expenses.dateHint')}
              >
                <Icon name="calendar" size={18} color={colors.textTertiary} strokeWidth={1.6} />
                <Text style={styles.pillValue} numberOfLines={1}>
                  {formatDisplayDate(date)}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
                onPress={() => {
                  haptics.tap();
                  setShowTimePicker(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('expenses.timeA11y', { value: formatDisplayTime(date) })}
                accessibilityHint={t('expenses.timeHint')}
              >
                <Icon name="clock" size={18} color={colors.textTertiary} strokeWidth={1.6} />
                <Text style={styles.pillValue} numberOfLines={1}>
                  {formatDisplayTime(date)}
                </Text>
              </Pressable>
            </View>

            <TextInput
              maxLength={200}
              value={note}
              onChangeText={setNote}
              placeholder={t('expenses.notePlaceholder')}
              placeholderTextColor={colors.textTertiary}
              style={[styles.noteInput, noteFocused && styles.noteInputFocused]}
              returnKeyType="done"
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
              accessibilityLabel={t('expenses.noteA11y')}
            />
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { paddingBottom: (compact ? spacing.sm : spacing.md) + insets.bottom },
          ]}
        >
          {!(keyboardOpen && noteFocused) && <NumericKeypad onKeyPress={handleKeyPress} keyHeight={keyHeight} />}

          <Pressable
            style={({ pressed }) => [
              styles.saveButton,
              compact && styles.saveButtonCompact,
              !canSave && styles.saveButtonDisabled,
              pressed && canSave && styles.saveButtonPressed,
            ]}
            onPress={handleSave}
            accessibilityRole="button"
            accessibilityLabel={isEdit ? t('expenses.saveChanges') : t('expenses.saveA11y')}
            accessibilityState={{ disabled: !canSave }}
          >
            <Text style={styles.saveButtonText}>{isEdit ? t('expenses.saveChanges') : t('expenses.save')}</Text>
          </Pressable>
        </View>

        {stamp !== null && (
          <View style={styles.stampLayer} pointerEvents="none">
            <Animated.View entering={STAMP} style={styles.stamp}>
              <Text style={styles.stampText} numberOfLines={1}>
                {stamp}
              </Text>
            </Animated.View>
          </View>
        )}
      </View>

      <DatePickerSheet
        visible={showDatePicker}
        date={date}
        onSelect={setDate}
        onClose={() => setShowDatePicker(false)}
      />

      <TimePickerSheet
        visible={showTimePicker}
        date={date}
        onSelect={setDate}
        onClose={() => setShowTimePicker(false)}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayBackdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.paper,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      boxShadow: `0 -12px 40px -12px ${colors.shadow}`,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.rule,
      alignSelf: 'center',
      marginTop: spacing.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: spacing.md,
      paddingRight: spacing.xs + 2,
      height: 48,
    },
    headerCompact: {
      height: minTouchTarget,
    },
    sheetTitle: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    closeButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeButtonPressed: {
      backgroundColor: colors.raised,
    },
    fieldsScroll: {
      flexGrow: 0,
      flexShrink: 1,
    },
    fields: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.xs,
    },
    fieldBlock: {
      paddingTop: spacing.sm + 4,
      gap: spacing.sm,
    },
    fieldBlockCompact: {
      paddingTop: spacing.sm,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    dateTimeRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    pill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      height: minTouchTarget,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.md,
      paddingHorizontal: spacing.sm + 4,
    },
    pillPressed: {
      backgroundColor: colors.raised,
    },
    pillValue: {
      ...textStyles.numeric,
      fontSize: 14.5,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    noteInput: {
      height: minTouchTarget,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: 0,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      color: colors.textPrimary,
      fontFamily: fontFamily.body,
      fontSize: 16,
    },
    noteInputFocused: {
      borderColor: colors.foil,
      boxShadow: `0 0 0 2px ${colors.foilSoft}`,
    },
    footer: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + 4,
      gap: spacing.sm + 4,
    },
    saveButton: {
      height: 52,
      borderRadius: radius.md,
      backgroundColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    saveButtonCompact: {
      height: 48,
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
    stampLayer: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.md,
      top: 96,
      alignItems: 'center',
    },
    stamp: {
      maxWidth: '100%',
      paddingVertical: 10,
      paddingHorizontal: spacing.md,
      borderWidth: borderWidth.stamp,
      borderColor: colors.stamp,
      borderRadius: radius.stamp,
      backgroundColor: colors.surface,
      boxShadow: `inset 0 0 0 2px ${colors.surface}, inset 0 0 0 3px ${colors.stamp}`,
      transform: [{ rotate: '-4deg' }],
    },
    stampText: {
      ...textStyles.stamp,
      color: colors.stamp,
    },
  });
