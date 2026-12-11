import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CategoryGridSheet,
  CategoryPicker,
  CategorySheetState,
} from '../src/components/CategoryPicker';
import { CategoryTiles } from '../src/components/composer/CategoryTiles';
import { DateTimeChips } from '../src/components/composer/DateTimeChips';
import { NoteField } from '../src/components/composer/NoteField';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { useSaveMotion } from '../src/components/motion/useSaveMotion';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../src/components/NumericKeypad';
import { ActionButton } from '../src/components/ui/ActionButton';
import { AppText } from '../src/components/ui/AppText';
import { IconButton } from '../src/components/ui/IconButton';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { useT } from '../src/i18n';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { safeBack, safeReplace } from '../src/lib/navGuard';
import { shouldShowKeypad, useBlurOnKeyboardHide } from '../src/lib/noteInput';
import { showSaveError } from '../src/lib/saveError';
import { useCategoryResolver, useCustomCategories } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { controlHeight, spacing, useTheme } from '../src/theme';

const DEFAULT_CATEGORY = 'Food';
const COMPACT_HEIGHT = 720;

export default function AddExpense() {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const resolve = useCategoryResolver();
  const { id, amount: amountParam } = useLocalSearchParams<{ id?: string; amount?: string }>();
  const editing = useExpensesStore((s) => (id ? s.expenses.find((e) => e.id === id) : undefined));
  const isEdit = !!id && !!editing;
  const [expression, setExpression] = useState(() => {
    if (editing) return paisasToRaw(editing.amount);
    return amountParam && /^\d{1,10}(\.\d{1,2})?$/.test(amountParam) ? amountParam : '';
  });
  const customs = useCustomCategories();
  const [category, setCategory] = useState(
    () => editing?.category || customs[0]?.name || DEFAULT_CATEGORY,
  );
  const [note, setNote] = useState(() => (editing ? editing.note : ''));
  const [date, setDate] = useState(() =>
    editing?.occurredAt !== undefined ? new Date(editing.occurredAt) : new Date(),
  );
  const [sheet, setSheet] = useState<CategorySheetState>({ mode: 'closed' });
  const [shakeKey, setShakeKey] = useState(0);
  const [noteFocused, setNoteFocused] = useState(false);
  const submittingRef = useRef(false);
  const noteRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
    return () => sub.remove();
  }, []);
  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const addExpense = useExpensesStore((s) => s.addExpense);
  const updateExpense = useExpensesStore((s) => s.updateExpense);
  const compact = windowHeight < COMPACT_HEIGHT;
  const canSave = resolution.ok;
  const saveMotion = useSaveMotion(canSave);

  useBlurOnKeyboardHide(noteRef);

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
      const noteIsAuto =
        !trimmedNote ||
        (!!editing &&
          trimmedNote === editing.note.trim() &&
          editing.note.trim() === editing.category);
      const finalNote = noteIsAuto ? category : trimmedNote;
      if (isEdit && id) {
        await updateExpense(id, { note: finalNote, amount: -amount, category, occurredAt: date });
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
      saveMotion.succeed(safeBack);
    } catch (error) {
      submittingRef.current = false;
      showSaveError('expense', error);
    }
  }

  const categoryLabel = resolve(category).label;
  const saveLabel = isEdit
    ? t('expenses.saveChanges')
    : canSave
      ? t('expenses.saveWith', { amount: formatAmount(resolution.paisas), category: categoryLabel })
      : t('expenses.save');

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bgPrimary, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScreenHeader
        backLabel={t('expenses.close')}
        titleRole="sheetTitle"
        title={isEdit ? t('expenses.edit.title') : t('expenses.add.title')}
        right={
          isEdit ? undefined : (
            <IconButton
              icon="camera"
              accessibilityLabel={t('expenses.scanA11y')}
              onPress={() => {
                haptics.tap();
                safeReplace('/scan-receipt');
              }}
            />
          )
        }
      />

      <View style={[styles.amount, compact && styles.amountCompact]}>
        {!compact && (
          <AppText variant="meta" tone="tertiary" align="center">
            {t('expenses.amountLabel')}
          </AppText>
        )}
        <ExpressionAmount expression={expression} shakeKey={shakeKey} compact={compact} />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.fields, compact && styles.fieldsCompact]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.block}>
          {!compact && !noteFocused && (
            <AppText variant="label" tone="secondary" style={styles.blockLabel}>
              {t('categories.title')}
            </AppText>
          )}
          {compact ? (
            <CategoryPicker value={category} onChange={setCategory} />
          ) : (
            <CategoryTiles
              value={category}
              onChange={setCategory}
              onMore={() => setSheet({ mode: 'grid' })}
              onEdit={(custom) => setSheet({ mode: 'editor', editing: custom, fromGrid: false })}
            />
          )}
        </View>

        <DateTimeChips date={date} onChange={setDate} />

        <NoteField
          ref={noteRef}
          value={note}
          onChangeText={setNote}
          placeholder={t('expenses.notePlaceholder')}
          accessibilityLabel={t('expenses.noteA11y')}
          onFocus={() => {
            setNoteFocused(true);
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
          }}
          onBlur={() => setNoteFocused(false)}
        />
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + (compact ? spacing.sm : spacing.stackGap) },
        ]}
      >
        {shouldShowKeypad(noteFocused) && (
          <NumericKeypad
            onKeyPress={handleKeyPress}
            keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
          />
        )}
        <Animated.View style={saveMotion.style}>
          <ActionButton
            label={saveLabel}
            accessibilityLabel={saveLabel}
            icon={canSave ? 'check' : undefined}
            onPress={handleSave}
            disabled={!canSave}
            style={!compact && styles.save}
          />
        </Animated.View>
      </View>

      <CategoryGridSheet
        sheet={sheet}
        onSheetChange={setSheet}
        value={category}
        onChange={setCategory}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  amount: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
  },
  amountCompact: {
    paddingTop: 0,
  },
  scroll: {
    flex: 1,
  },
  fields: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    gap: spacing.stackGap,
  },
  fieldsCompact: {
    gap: spacing.sm,
  },
  block: {
    gap: spacing.sm,
  },
  blockLabel: {
    marginHorizontal: spacing.xs,
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    gap: spacing.stackGap,
  },
  save: {
    minHeight: controlHeight.button + 8,
  },
});
