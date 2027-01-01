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
import { AccountPickerChip, PayerDebtNote, PayerPickerChip } from '../src/components/accounts';
import { CategoryTiles } from '../src/components/composer/CategoryTiles';
import { DateTimeChips } from '../src/components/composer/DateTimeChips';
import { NoteField } from '../src/components/composer/NoteField';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { IncomeCategoryTiles } from '../src/components/income/IncomeCategoryTiles';
import { useSaveMotion } from '../src/components/motion/useSaveMotion';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../src/components/NumericKeypad';
import { ActionButton } from '../src/components/ui/ActionButton';
import { AppText } from '../src/components/ui/AppText';
import { IconButton } from '../src/components/ui/IconButton';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { SegmentedUnderline } from '../src/components/ui/SegmentedUnderline';
import { useT } from '../src/i18n';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { personPayerRef } from '../src/lib/expensePayer';
import { haptics } from '../src/lib/haptics';
import { DEFAULT_INCOME_CATEGORY } from '../src/lib/incomeCategories';
import {
  type EntryMode,
  initialExpenseAccountId,
  initialExpensePersonId,
  lastUsedAccountId,
  parseEntryMode,
  shouldLinkExpense,
  usableOr,
} from '../src/lib/incomeForm';
import { formatAmount } from '../src/lib/money';
import { safeBack, safeReplace } from '../src/lib/navGuard';
import { shouldShowKeypad, useBlurOnKeyboardHide } from '../src/lib/noteInput';
import { showActionError, showSaveError } from '../src/lib/saveError';
import { getDefaultAccountId, useAccountsStore } from '../src/store/useAccountsStore';
import { useCategoryResolver, useCustomCategories } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useIncomeCategoryResolver } from '../src/store/useIncomeCategoriesStore';
import { useIncomeStore } from '../src/store/useIncomeStore';
import { controlHeight, spacing, useTheme } from '../src/theme';

const DEFAULT_CATEGORY = 'Food';
const COMPACT_HEIGHT = 720;

export default function AddExpense() {
  return <EntryComposer />;
}

export function EntryComposer({ initialMode }: { initialMode?: EntryMode }) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const resolve = useCategoryResolver();
  const resolveIncome = useIncomeCategoryResolver();
  const {
    id,
    amount: amountParam,
    mode: modeParam,
    accountId: accountParam,
  } = useLocalSearchParams<{ id?: string; amount?: string; mode?: string; accountId?: string }>();
  const startMode = initialMode ?? parseEntryMode(modeParam);
  const editing = useExpensesStore((s) =>
    id && startMode === 'expense' ? s.expenses.find((e) => e.id === id) : undefined,
  );
  const editingIncome = useIncomeStore((s) =>
    id && startMode === 'income' ? s.incomes.find((i) => i.id === id) : undefined,
  );
  const isEdit = !!id && (!!editing || !!editingIncome);
  const [mode, setMode] = useState<EntryMode>(startMode);
  const isIncome = mode === 'income';
  const [expression, setExpression] = useState(() => {
    if (editing) return paisasToRaw(editing.amount);
    if (editingIncome) return paisasToRaw(editingIncome.amount);
    return amountParam && /^\d{1,10}(\.\d{1,2})?$/.test(amountParam) ? amountParam : '';
  });
  const customs = useCustomCategories();
  const [category, setCategory] = useState(
    () => editing?.category || customs[0]?.name || DEFAULT_CATEGORY,
  );
  const [incomeCategory, setIncomeCategory] = useState(
    () => editingIncome?.category || DEFAULT_INCOME_CATEGORY,
  );
  const [note, setNote] = useState(() => editing?.note ?? editingIncome?.note ?? '');
  const [date, setDate] = useState(() => {
    const at = editing?.occurredAt ?? editingIncome?.occurredAt;
    return at !== undefined ? new Date(at) : new Date();
  });
  const [initialAccountId] = useState(() => {
    const { accounts, links } = useAccountsStore.getState();
    const fallback = getDefaultAccountId();
    if (editingIncome) return editingIncome.accountId;
    if (editing) return initialExpenseAccountId(editing.id, accounts, links, fallback);
    const lastUsed = lastUsedAccountId(accounts, useIncomeStore.getState().incomes, links.values());
    return usableOr(accounts, accountParam, lastUsed);
  });
  const [accountId, setAccountId] = useState(initialAccountId);
  const [initialPersonId] = useState(() =>
    initialExpensePersonId(editing?.id, useAccountsStore.getState().links),
  );
  const [personId, setPersonId] = useState(initialPersonId);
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
  const addIncome = useIncomeStore((s) => s.addIncome);
  const updateIncome = useIncomeStore((s) => s.updateIncome);
  const setExpenseAccount = useAccountsStore((s) => s.setExpenseAccount);
  const compact = windowHeight < COMPACT_HEIGHT;
  const canSave = resolution.ok;
  const saveMotion = useSaveMotion(canSave);

  useBlurOnKeyboardHide(noteRef);

  function handleKeyPress(key: string) {
    setExpression((prev) => applyExpressionKey(prev, key));
  }

  function selectAccount(nextAccountId: string) {
    setAccountId(nextAccountId);
    setPersonId(undefined);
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
    if (isIncome) {
      await saveIncome(amount);
      return;
    }
    try {
      const trimmedNote = note.trim();
      const noteIsAuto =
        !trimmedNote ||
        (!!editing &&
          trimmedNote === editing.note.trim() &&
          editing.note.trim() === editing.category);
      const finalNote = noteIsAuto ? category : trimmedNote;
      let expenseId: string | undefined = id;
      if (isEdit && id) {
        await updateExpense(id, { note: finalNote, amount: -amount, category, occurredAt: date });
      } else {
        expenseId = await addExpense({
          note: finalNote,
          amount: -amount,
          category,
          occurredAt: date,
          source: 'manual',
        });
      }
      const chosen = personId ? personPayerRef(personId) : (accountId ?? getDefaultAccountId());
      const initialPayer = initialPersonId ? personPayerRef(initialPersonId) : initialAccountId;
      if (expenseId && shouldLinkExpense(isEdit, chosen, initialPayer)) {
        try {
          await setExpenseAccount(expenseId, chosen);
        } catch (error) {
          showActionError(t(personId ? 'expenses.payer.error' : 'income.error.account'), error);
        }
      }
      haptics.success();
      saveMotion.succeed(safeBack);
    } catch (error) {
      submittingRef.current = false;
      showSaveError('expense', error);
    }
  }

  async function saveIncome(amount: number) {
    try {
      const chosen = accountId ?? getDefaultAccountId();
      if (!chosen) throw new Error(t('accounts.picker.title'));
      const input = {
        accountId: chosen,
        amount,
        category: incomeCategory,
        note: note.trim() || undefined,
        occurredAt: date,
      };
      if (isEdit && id) await updateIncome(id, input);
      else await addIncome({ ...input, source: 'manual' });
      haptics.success();
      saveMotion.succeed(safeBack);
    } catch (error) {
      submittingRef.current = false;
      showSaveError(t('income.error.save'), error);
    }
  }

  const categoryLabel = isIncome ? resolveIncome(incomeCategory).label : resolve(category).label;
  const title = isIncome
    ? t(isEdit ? 'income.edit.title' : 'income.add.title')
    : t(isEdit ? 'expenses.edit.title' : 'expenses.add.title');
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
        title={title}
        right={
          isEdit || isIncome ? undefined : (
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

      {!isEdit && (
        <View style={styles.mode}>
          <SegmentedUnderline<EntryMode>
            options={[
              { key: 'expense', label: t('income.mode.expense') },
              { key: 'income', label: t('income.mode.income') },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
      )}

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
              {isIncome ? t('income.categories') : t('categories.title')}
            </AppText>
          )}
          {isIncome ? (
            <IncomeCategoryTiles value={incomeCategory} onChange={setIncomeCategory} />
          ) : compact ? (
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

        <DateTimeChips date={date} onChange={setDate}>
          {isIncome ? (
            <AccountPickerChip value={accountId} onChange={selectAccount} />
          ) : (
            <PayerPickerChip
              accountId={accountId}
              personId={personId}
              onSelectAccount={selectAccount}
              onSelectPerson={setPersonId}
            />
          )}
        </DateTimeChips>
        {!isIncome && personId && resolution.ok && (
          <PayerDebtNote personId={personId} amount={resolution.paisas} />
        )}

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

      {!isIncome && (
        <CategoryGridSheet
          sheet={sheet}
          onSheetChange={setSheet}
          value={category}
          onChange={setCategory}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  mode: {
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.xs,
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
