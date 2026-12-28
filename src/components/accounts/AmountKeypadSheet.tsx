import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useT } from '../../i18n';
import { openingBalanceFrom } from '../../lib/accountForm';
import { applyExpressionKey } from '../../lib/amountExpression';
import { haptics } from '../../lib/haptics';
import { spacing } from '../../theme';
import { ExpressionAmount } from '../ExpressionAmount';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../NumericKeypad';
import { ActionButton } from '../ui/ActionButton';
import { AppText } from '../ui/AppText';
import { BottomSheet } from '../ui/BottomSheet';

const COMPACT_HEIGHT = 720;

export interface AmountKeypadSheetProps {
  visible: boolean;
  title: string;
  hint?: string;
  expression: string;
  onDone: (expression: string, paisas: number) => void;
  onClose: () => void;
}

export function AmountKeypadSheet({
  visible,
  title,
  hint,
  expression: initial,
  onDone,
  onClose,
}: AmountKeypadSheetProps) {
  const t = useT();
  const { height } = useWindowDimensions();
  const compact = height < COMPACT_HEIGHT;
  const [expression, setExpression] = useState(initial);
  const [shakeKey, setShakeKey] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setExpression(initial);
  }

  function done() {
    const result = openingBalanceFrom(expression);
    if (!result.ok) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    haptics.tap();
    onDone(expression, result.paisas);
  }

  return (
    <BottomSheet
      dismissKeyboard
      visible={visible}
      title={title}
      onClose={onClose}
      testID="amount-keypad-sheet"
    >
      <View style={styles.body}>
        {!!hint && (
          <AppText variant="caption" tone="secondary" align="center">
            {hint}
          </AppText>
        )}
        <ExpressionAmount expression={expression} shakeKey={shakeKey} compact={compact} />
        <NumericKeypad
          onKeyPress={(key) => setExpression((prev) => applyExpressionKey(prev, key))}
          keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
        />
        <ActionButton label={t('accounts.form.done')} icon="check" onPress={done} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.stackGap, paddingTop: spacing.xs },
});
