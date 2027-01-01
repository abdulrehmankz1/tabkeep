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
import { AccountPickerChip } from '../src/components/accounts';
import { DateTimeChips } from '../src/components/composer/DateTimeChips';
import { NoteField } from '../src/components/composer/NoteField';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { Icon } from '../src/components/icons';
import { useSaveMotion } from '../src/components/motion/useSaveMotion';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../src/components/NumericKeypad';
import { ActionButton, AppText, IconButton, ScreenHeader } from '../src/components/ui';
import { useT } from '../src/i18n';
import { isUsableAccount } from '../src/lib/accountBalance';
import { exceedsBalance } from '../src/lib/accountForm';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { movementFromTransfer } from '../src/lib/entryMovement';
import { haptics } from '../src/lib/haptics';
import { usableOr } from '../src/lib/incomeForm';
import { formatAmount } from '../src/lib/money';
import { safeBack, safePush } from '../src/lib/navGuard';
import { shouldShowKeypad, useBlurOnKeyboardHide } from '../src/lib/noteInput';
import { showActionError } from '../src/lib/saveError';
import { useAccountBalances } from '../src/store/financeSelectors';
import {
  deleteTransferWithUndo,
  getDefaultAccountId,
  useAccountsStore,
} from '../src/store/useAccountsStore';
import { controlHeight, spacing, useTheme } from '../src/theme';

const COMPACT_HEIGHT = 720;

function param(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export default function TransferScreen() {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const params = useLocalSearchParams<{ id?: string; from?: string; to?: string }>();
  const id = param(params.id);
  const editing = useAccountsStore((s) =>
    id
      ? s.transfers.find((x) => x.id === id && !x.deletedAt && !movementFromTransfer(x))
      : undefined,
  );
  const accounts = useAccountsStore((s) => s.accounts);
  const balances = useAccountBalances();

  const [from, setFrom] = useState<string | undefined>(
    () => editing?.fromAccountId ?? usableOr(accounts, param(params.from), getDefaultAccountId()),
  );
  const [to, setTo] = useState<string | undefined>(() => {
    if (editing) return editing.toAccountId;
    const wanted = usableOr(accounts, param(params.to), undefined);
    if (wanted) return wanted;
    const source = usableOr(accounts, param(params.from), getDefaultAccountId());
    return accounts.find((a) => isUsableAccount(a) && a.id !== source)?.id;
  });
  const [expression, setExpression] = useState(() => (editing ? paisasToRaw(editing.amount) : ''));
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(() => (editing ? new Date(editing.occurredAt) : new Date()));
  const [shakeKey, setShakeKey] = useState(0);
  const [openedAt] = useState(() => Date.now());
  const [noteFocused, setNoteFocused] = useState(false);
  const submittingRef = useRef(false);
  const noteRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  useBlurOnKeyboardHide(noteRef);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
    return () => sub.remove();
  }, []);

  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const same = !!from && from === to;
  const canSave = resolution.ok && !!from && !!to && !same;
  const saveMotion = useSaveMotion(canSave);
  const compact = windowHeight < COMPACT_HEIGHT;
  const source = accounts.find((a) => a.id === from);
  const sourceBalance =
    (from ? (balances.get(from) ?? 0) : 0) +
    (editing && editing.fromAccountId === from && editing.occurredAt <= openedAt
      ? editing.amount
      : 0);
  const warn = resolution.ok && !!source && exceedsBalance(resolution.paisas, sourceBalance);

  if (id && !editing) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgPrimary, paddingTop: insets.top }]}>
        <ScreenHeader backIcon="x" backLabel={t('accounts.form.close')} />
        <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
          {t('accounts.transferForm.missing')}
        </AppText>
      </View>
    );
  }

  function swap() {
    haptics.select();
    setFrom(to);
    setTo(from);
  }

  async function handleSave() {
    if (submittingRef.current) return;
    if (!resolution.ok || !from || !to || same) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    submittingRef.current = true;
    const input = {
      fromAccountId: from,
      toAccountId: to,
      amount: resolution.paisas,
      note: note.trim(),
      occurredAt: date,
    };
    try {
      const store = useAccountsStore.getState();
      if (editing) await store.updateTransfer(editing.id, input);
      else await store.addTransfer(input);
      haptics.success();
      saveMotion.succeed(safeBack);
    } catch (error) {
      submittingRef.current = false;
      showActionError(t('accounts.transferForm.saveError'), error);
    }
  }

  async function handleDelete() {
    if (!editing) return;
    haptics.tap();
    if (await deleteTransferWithUndo(editing.id)) safeBack();
  }

  const saveLabel = editing
    ? t('accounts.transferForm.saveChanges')
    : resolution.ok
      ? t('accounts.transferForm.save', { amount: formatAmount(resolution.paisas) })
      : t('accounts.transferForm.title');
  const addAccount = () => safePush('/add-account');

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bgPrimary, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScreenHeader
        backIcon="x"
        backLabel={t('accounts.form.close')}
        titleRole="sheetTitle"
        title={editing ? t('accounts.transferForm.editTitle') : t('accounts.transferForm.title')}
        right={
          editing ? (
            <IconButton
              icon="trash"
              color={colors.moneyOut}
              accessibilityLabel={t('accounts.transferForm.delete')}
              onPress={handleDelete}
            />
          ) : undefined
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
        <View style={styles.accounts} testID="transfer-accounts">
          <View style={styles.side}>
            <AppText variant="meta" tone="tertiary">
              {t('accounts.transferForm.from')}
            </AppText>
            <AccountPickerChip
              testID="transfer-from"
              allowEmpty
              value={from}
              onChange={setFrom}
              excludeId={to}
              title={t('accounts.transferForm.fromTitle')}
              onAddAccount={addAccount}
              style={styles.chip}
            />
          </View>
          <View style={styles.swap}>
            <IconButton
              icon="swap"
              accessibilityLabel={t('accounts.transferForm.swap')}
              onPress={swap}
              testID="transfer-swap"
            />
          </View>
          <View style={styles.side}>
            <AppText variant="meta" tone="tertiary">
              {t('accounts.transferForm.to')}
            </AppText>
            <AccountPickerChip
              testID="transfer-to"
              allowEmpty
              value={to}
              onChange={setTo}
              excludeId={from}
              title={t('accounts.transferForm.toTitle')}
              onAddAccount={addAccount}
              style={styles.chip}
            />
          </View>
        </View>

        {same && (
          <AppText variant="caption" tone="out" testID="transfer-same">
            {t('accounts.transferForm.same')}
          </AppText>
        )}
        {!to && (
          <AppText variant="caption" tone="secondary" testID="transfer-need-second">
            {t('accounts.transferForm.needSecond')}
          </AppText>
        )}
        {warn && source && (
          <View style={styles.warn} testID="transfer-warning">
            <Icon name="warntri" size={16} color={colors.warning} />
            <AppText variant="caption" tone="secondary" style={styles.warnText}>
              {t('accounts.transferForm.warning', {
                name: source.name,
                amount: formatAmount(sourceBalance),
              })}
            </AppText>
          </View>
        )}

        <DateTimeChips date={date} onChange={setDate} />

        <NoteField
          ref={noteRef}
          value={note}
          onChangeText={setNote}
          placeholder={t('accounts.transferForm.notePlaceholder')}
          accessibilityLabel={t('accounts.transferForm.noteA11y')}
          onFocus={() => {
            setNoteFocused(true);
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
          }}
          onBlur={() => setNoteFocused(false)}
        />

        {!noteFocused && (
          <AppText variant="meta" tone="tertiary">
            {t('accounts.transferForm.explainer')}
          </AppText>
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + (compact ? spacing.sm : spacing.stackGap) },
        ]}
      >
        {shouldShowKeypad(noteFocused) && (
          <NumericKeypad
            onKeyPress={(key) => setExpression((prev) => applyExpressionKey(prev, key))}
            keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
          />
        )}
        <Animated.View style={saveMotion.style}>
          <ActionButton
            testID="transfer-save"
            label={saveLabel}
            accessibilityLabel={saveLabel}
            icon={canSave ? 'check' : undefined}
            onPress={handleSave}
            disabled={!canSave}
            style={!compact && styles.save}
          />
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missing: { marginTop: spacing.xl, paddingHorizontal: spacing.screen },
  amount: { paddingHorizontal: spacing.screen, paddingTop: spacing.xs },
  amountCompact: { paddingTop: 0 },
  scroll: { flex: 1 },
  fields: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    gap: spacing.stackGap,
  },
  fieldsCompact: { gap: spacing.sm },
  accounts: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  side: { flex: 1, minWidth: 0, gap: spacing.xs },
  chip: { alignSelf: 'stretch' },
  swap: { transform: [{ rotate: '90deg' }] },
  warn: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  warnText: { flex: 1 },
  footer: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm, gap: spacing.stackGap },
  save: { minHeight: controlHeight.button + 8 },
});
