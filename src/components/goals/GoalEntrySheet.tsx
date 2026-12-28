import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useT } from '../../i18n';
import { applyExpressionKey, resolveAmount } from '../../lib/amountExpression';
import { exceedsBalance, withdrawIssue } from '../../lib/goalMeta';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { shouldShowKeypad, useBlurOnKeyboardHide } from '../../lib/noteInput';
import { showSaveError } from '../../lib/saveError';
import { useAccountBalance, useGoalHeld } from '../../store/financeSelectors';
import { useAccount, useDefaultAccountId } from '../../store/useAccountsStore';
import type { GoalEntryItem } from '../../lib/goalProgress';
import { useGoalsStore } from '../../store/useGoalsStore';
import { spacing, useTheme } from '../../theme';
import { AccountPickerChip } from '../accounts/AccountPickerChip';
import { DateTimeChips } from '../composer/DateTimeChips';
import { NoteField } from '../composer/NoteField';
import { ExpressionAmount } from '../ExpressionAmount';
import { Icon } from '../icons';
import { EnterView } from '../motion/EnterView';
import { useSystemReduceMotion } from '../motion/useSystemReduceMotion';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../NumericKeypad';
import { ActionButton } from '../ui/ActionButton';
import { AppText } from '../ui/AppText';
import { BottomSheet } from '../ui/BottomSheet';

export type GoalEntryKind = 'deposit' | 'withdraw';

const COMPACT_HEIGHT = 720;

export interface GoalEntrySheetProps {
  visible: boolean;
  goalId: string;
  kind: GoalEntryKind;
  entry?: GoalEntryItem;
  onClose: () => void;
  onSaved?: (kind: GoalEntryKind, amount: number) => void;
}

export function GoalEntrySheet({
  visible,
  goalId,
  kind,
  entry,
  onClose,
  onSaved,
}: GoalEntrySheetProps) {
  const t = useT();
  const heldNow = useGoalHeld(goalId);
  const withdraw = kind === 'withdraw';
  const held = entry && withdraw ? heldNow + entry.amount : heldNow;
  const title = entry
    ? t(withdraw ? 'goals.sheet.editWithdrawTitle' : 'goals.sheet.editDepositTitle')
    : t(withdraw ? 'goals.sheet.withdrawTitle' : 'goals.sheet.depositTitle');
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={t('goals.sheet.available', { amount: formatAmount(held) })}
      testID="goal-entry-sheet"
    >
      {visible ? (
        <EntryForm
          goalId={goalId}
          kind={kind}
          held={held}
          entry={entry}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </BottomSheet>
  );
}

function EntryForm({
  goalId,
  kind,
  held,
  entry,
  onClose,
  onSaved,
}: {
  goalId: string;
  kind: GoalEntryKind;
  held: number;
  entry?: GoalEntryItem;
  onClose: () => void;
  onSaved?: (kind: GoalEntryKind, amount: number) => void;
}) {
  const t = useT();
  const colors = useTheme();
  const reduceMotion = useSystemReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  const compact = windowHeight < COMPACT_HEIGHT;
  const defaultAccountId = useDefaultAccountId();
  const [accountId, setAccountId] = useState<string | undefined>(
    entry?.accountId ?? defaultAccountId,
  );
  const account = useAccount(accountId ?? defaultAccountId);
  const balance = useAccountBalance(account?.id);
  const [expression, setExpression] = useState(() =>
    entry ? String(Number((entry.amount / 100).toFixed(2))) : '',
  );
  const [date, setDate] = useState(() => (entry ? new Date(entry.occurredAt) : new Date()));
  const [note, setNote] = useState(entry?.note ?? '');
  const [noteFocused, setNoteFocused] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const noteRef = useRef<TextInput>(null);
  useBlurOnKeyboardHide(noteRef);

  const withdraw = kind === 'withdraw';
  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const amount = resolution.ok ? resolution.paisas : 0;
  const issue = withdraw ? withdrawIssue(amount, held) : null;
  const tooMuch = issue === 'tooMuch';
  const warnBalance = !entry && !withdraw && !!account && exceedsBalance(amount, balance);
  const canSave = resolution.ok && !tooMuch && !!account;
  const tooMuchText = t('goals.sheet.tooMuch', { amount: formatAmount(held) });
  const wasTooMuch = useRef(false);

  useEffect(() => {
    if (tooMuch && !wasTooMuch.current) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      AccessibilityInfo.announceForAccessibility(tooMuchText);
    }
    wasTooMuch.current = tooMuch;
  }, [tooMuch, tooMuchText]);

  async function handleSave() {
    if (submittingRef.current) return;
    if (!resolution.ok || tooMuch || !account) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    submittingRef.current = true;
    setSaving(true);
    try {
      if (entry) {
        await useGoalsStore.getState().updateEntry(entry.id, {
          accountId: account.id,
          amount: resolution.paisas,
          note: note.trim() || null,
          occurredAt: date,
        });
      } else {
        await useGoalsStore.getState().addEntry(goalId, {
          accountId: account.id,
          kind,
          amount: resolution.paisas,
          note: note.trim() || undefined,
          occurredAt: date,
        });
      }
      haptics.success();
      onSaved?.(kind, resolution.paisas);
      onClose();
    } catch (error) {
      submittingRef.current = false;
      setSaving(false);
      showSaveError('goal', error);
    }
  }

  const label = entry
    ? t('goals.sheet.saveChanges')
    : resolution.ok
      ? t(withdraw ? 'goals.sheet.saveWithdraw' : 'goals.sheet.saveDeposit', {
          amount: formatAmount(resolution.paisas),
        })
      : t('goals.sheet.save');

  return (
    <View style={styles.body}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.fields}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ExpressionAmount expression={expression} shakeKey={shakeKey} compact />
        {tooMuch ? (
          <EnterView enabled={!reduceMotion} duration={150} style={styles.message}>
            <Icon name="warntri" size={16} color={colors.moneyOut} />
            <AppText
              variant="caption"
              color={colors.moneyOut}
              style={styles.messageText}
              accessibilityLiveRegion="polite"
              testID="goal-entry-error"
            >
              {tooMuchText}
            </AppText>
          </EnterView>
        ) : warnBalance && account ? (
          <View style={styles.message}>
            <Icon name="info" size={16} color={colors.textSecondary} />
            <AppText
              variant="caption"
              tone="secondary"
              style={styles.messageText}
              testID="goal-entry-warning"
            >
              {t('goals.sheet.overBalance', {
                account: account.name,
                amount: formatAmount(balance),
              })}
            </AppText>
          </View>
        ) : null}
        <DateTimeChips date={date} onChange={setDate}>
          <AccountPickerChip
            value={account?.id}
            onChange={setAccountId}
            title={withdraw ? t('goals.sheet.to') : t('goals.sheet.from')}
            testID="goal-entry-account"
          />
        </DateTimeChips>
        <NoteField
          ref={noteRef}
          value={note}
          onChangeText={setNote}
          placeholder={t('goals.sheet.notePlaceholder')}
          accessibilityLabel={t('goals.sheet.noteA11y')}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
        />
      </ScrollView>
      {shouldShowKeypad(noteFocused) && (
        <NumericKeypad
          onKeyPress={(key) => setExpression((prev) => applyExpressionKey(prev, key))}
          keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
        />
      )}
      <ActionButton
        label={label}
        accessibilityLabel={label}
        icon={canSave ? 'check' : undefined}
        onPress={handleSave}
        disabled={!resolution.ok || !account}
        loading={saving}
        testID="goal-entry-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexShrink: 1, gap: spacing.stackGap },
  scroll: { flexGrow: 0, flexShrink: 1 },
  fields: { gap: spacing.stackGap, paddingTop: spacing.xs },
  message: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  messageText: { flexShrink: 1 },
});
