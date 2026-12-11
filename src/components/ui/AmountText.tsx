import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { maxFontScale, textStyles, useTheme } from '../../theme';
import { Icon } from '../icons';
import { signFor, Tone } from './format';

export type NumericRole = 'numericSmall' | 'numeric' | 'numericMedium' | 'numericLarge';

export interface AmountTextProps {
  amount: number;
  tone: Tone;
  role?: NumericRole;
  arrow?: boolean;
  sign?: boolean;
  color?: string;
  fit?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

const ARROW_SIZE: Record<NumericRole, number> = {
  numericSmall: 14,
  numeric: 16,
  numericMedium: 18,
  numericLarge: 20,
};

export function amountLabel(amount: number, tone: Tone, sign = false): string {
  const mark = sign ? signFor(tone) : '';
  return `${mark}${mark ? ' ' : ''}${formatAmount(Math.abs(amount))}`;
}

export function AmountText({
  amount,
  tone,
  role = 'numeric',
  arrow = true,
  sign = false,
  color,
  fit,
  accessibilityLabel,
  style,
  textStyle,
  testID,
}: AmountTextProps) {
  const t = useT();
  const colors = useTheme();
  const fg =
    color ??
    (tone === 'in' ? colors.moneyIn : tone === 'out' ? colors.moneyOut : colors.textPrimary);
  const text = amountLabel(amount, tone, sign);
  const a11y =
    accessibilityLabel ??
    (tone === 'neutral'
      ? text
      : t(tone === 'in' ? 'common.amount.in' : 'common.amount.out', {
          amount: formatAmount(Math.abs(amount)),
        }));

  return (
    <View
      style={[styles.row, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={a11y}
      testID={testID}
    >
      {arrow && tone !== 'neutral' ? (
        <Icon
          name={tone === 'in' ? 'arrowdown' : 'arrowup'}
          size={ARROW_SIZE[role]}
          color={fg}
          strokeWidth={2.2}
        />
      ) : null}
      <Text
        style={[textStyles[role], { color: fg }, styles.text, textStyle]}
        numberOfLines={1}
        adjustsFontSizeToFit={fit}
        minimumFontScale={0.85}
        maxFontSizeMultiplier={maxFontScale[role]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  text: { flexShrink: 1 },
});
