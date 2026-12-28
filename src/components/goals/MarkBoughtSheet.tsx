import { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useT } from '../../i18n';
import { applyExpressionKey, resolveAmount } from '../../lib/amountExpression';
import { paisasToRaw } from '../../lib/amountInput';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { useGoalHeld } from '../../store/financeSelectors';
import { useAccount, useDefaultAccountId } from '../../store/useAccountsStore';
import { useCategoryResolver, useCustomCategories } from '../../store/useCategoriesStore';
import { markGoalBoughtWithUndo } from '../../store/useGoalsStore';
import { maxFontScale, minTouchTarget, spacing, textStyles, useTheme } from '../../theme';
import { AccountPickerChip } from '../accounts/AccountPickerChip';
import { CategoryPicker } from '../CategoryPicker';
import { ExpressionAmount } from '../ExpressionAmount';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../NumericKeypad';
import { ActionButton } from '../ui/ActionButton';
import { AppText } from '../ui/AppText';
import { BottomSheet } from '../ui/BottomSheet';

const COMPACT_HEIGHT = 720;
const FALLBACK_CATEGORY = 'Other';

export interface MarkBoughtSheetProps {
  visible: boolean;
  goalId: string;
  onClose: () => void;
  onDone?: () => void;
}

export function MarkBoughtSheet({ visible, goalId, onClose, onDone }: MarkBoughtSheetProps) {
  const t = useT();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('goals.bought.title')}
      testID="goal-bought-sheet"
    >
      {visible ? <BoughtForm goalId={goalId} onClose={onClose} onDone={onDone} /> : null}
    </BottomSheet>
  );
}

function BoughtForm({
  goalId,
  onClose,
  onDone,
}: {
  goalId: string;
  onClose: () => void;
  onDone?: () => void;
}) {
  const t = useT();
  const colors = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const compact = windowHeight < COMPACT_HEIGHT;
  const held = useGoalHeld(goalId);
  const customs = useCustomCategories();
  const resolve = useCategoryResolver();
  const defaultAccountId = useDefaultAccountId();
  const [accountId, setAccountId] = useState<string | undefined>(defaultAccountId);
  const account = useAccount(accountId ?? defaultAccountId);
  const [record, setRecord] = useState(true);
  const [expression, setExpression] = useState(() => (held > 0 ? paisasToRaw(held) : ''));
  const [category, setCategory] = useState(() => customs[0]?.name ?? FALLBACK_CATEGORY);
  const [shakeKey, setShakeKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const priceOk = !record || resolution.ok;

  function toggle(next: boolean) {
    haptics.select();
    setRecord(next);
  }

  async function handleConfirm() {
    if (submittingRef.current) return;
    if (!priceOk || !account) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    submittingRef.current = true;
    setSaving(true);
    const result = await markGoalBoughtWithUndo(goalId, {
      accountId: account.id,
      price: record && resolution.ok ? resolution.paisas : 0,
      createExpense: record,
      category,
      occurredAt: new Date(),
    });
    if (!result) {
      submittingRef.current = false;
      setSaving(false);
      return;
    }
    haptics.success();
    onClose();
    onDone?.();
  }

  const recordLabel = t('goals.bought.record');

  return (
    <View style={styles.body}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.fields}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => toggle(!record)}
          accessibilityRole="switch"
          accessibilityState={{ checked: record }}
          accessibilityLabel={recordLabel}
          testID="goal-bought-toggle"
          style={({ pressed }) => [styles.toggleRow, pressed && styles.pressed]}
        >
          <View style={styles.toggleText}>
            <Text
              style={[textStyles.bodyStrong, { color: colors.textPrimary }]}
              maxFontSizeMultiplier={maxFontScale.bodyStrong}
            >
              {recordLabel}
            </Text>
            <Text
              style={[textStyles.meta, { color: colors.textTertiary }]}
              maxFontSizeMultiplier={maxFontScale.meta}
            >
              {t('goals.bought.recordBody', { category: resolve(category).label })}
            </Text>
          </View>
          <Switch
            value={record}
            onValueChange={toggle}
            trackColor={{ true: colors.brandSoft, false: colors.border }}
            thumbColor={record ? colors.brand : colors.textTertiary}
            ios_backgroundColor={colors.border}
            accessibilityLabel={recordLabel}
            testID="goal-bought-switch"
          />
        </Pressable>
        {record ? (
          <>
            <AppText variant="label" tone="secondary">
              {t('goals.bought.price')}
            </AppText>
            <ExpressionAmount expression={expression} shakeKey={shakeKey} compact />
            <CategoryPicker value={category} onChange={setCategory} />
          </>
        ) : null}
        <View style={styles.chips}>
          <AccountPickerChip
            value={account?.id}
            onChange={setAccountId}
            title={t('goals.bought.account')}
            testID="goal-bought-account"
          />
        </View>
        {account ? (
          <AppText variant="caption" tone="secondary" testID="goal-bought-release">
            {t('goals.bought.release', { amount: formatAmount(held), account: account.name })}
          </AppText>
        ) : null}
      </ScrollView>
      {record ? (
        <NumericKeypad
          onKeyPress={(key) => setExpression((prev) => applyExpressionKey(prev, key))}
          keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
        />
      ) : null}
      <ActionButton
        label={t('goals.bought.confirm')}
        icon="check"
        onPress={handleConfirm}
        disabled={!account}
        loading={saving}
        testID="goal-bought-confirm"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexShrink: 1, gap: spacing.stackGap },
  scroll: { flexGrow: 0, flexShrink: 1 },
  fields: { gap: spacing.stackGap, paddingTop: spacing.xs },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: minTouchTarget,
  },
  toggleText: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
