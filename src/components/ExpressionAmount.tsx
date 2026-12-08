import { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import { formatAmountExpression, hasOperator, resolveAmount } from '../lib/amountExpression';
import { formatAmount } from '../lib/money';
import { getCurrentCurrency, useSettingsStore } from '../store/useSettingsStore';
import { borderWidth, spacing, textStyles, ThemeColors, useTheme } from '../theme';

interface ExpressionAmountProps {
  expression: string;
  shakeKey: number;
  compact?: boolean;
}

function splitAmount(paisas: number): { symbol: string; digits: string } {
  const symbol = getCurrentCurrency().symbol;
  const full = formatAmount(paisas);
  const digits = full.startsWith(`${symbol} `) ? full.slice(symbol.length + 1) : full;
  return { symbol, digits };
}

export function ExpressionAmount({ expression, shakeKey, compact = false }: ExpressionAmountProps) {
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [shift] = useState(() => new Animated.Value(0));
  const resolved = useMemo(() => resolveAmount(expression), [expression]);
  const showExpression = hasOperator(expression);
  const hint = showExpression && !resolved.ok ? t(`keypad.hint.${resolved.reason}`) : null;
  const paisas = resolved.ok ? resolved.paisas : 0;
  const { symbol, digits } = splitAmount(paisas);
  const base = compact ? 36 : 44;
  const size = digits.length > 13 ? base - 18 : digits.length > 9 ? base - 10 : base;

  useEffect(() => {
    if (shakeKey === 0) return;
    Animated.sequence([
      Animated.timing(shift, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shift, { toValue: -8, duration: 70, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 5, duration: 60, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [shakeKey, shift]);

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.display, { transform: [{ translateX: shift }] }]}>
        <Text style={styles.expression} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {showExpression ? formatAmountExpression(expression) : ' '}
        </Text>
        <View
          style={styles.resultRow}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={formatAmount(paisas)}
        >
          <Text style={[styles.symbol, { fontSize: Math.round(size * 0.36) }]}>{symbol}</Text>
          <Text
            style={[styles.amount, { fontSize: size, lineHeight: Math.round(size * 1.15) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {digits}
          </Text>
        </View>
        <Text style={styles.hint} accessibilityLiveRegion="polite">
          {hint ?? ''}
        </Text>
      </Animated.View>
      <View style={styles.rule} />
      <View style={[styles.rule, styles.ruleSecond]} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      paddingHorizontal: spacing.xs,
    },
    display: {
      alignItems: 'flex-end',
    },
    expression: {
      ...textStyles.numeric,
      fontFamily: textStyles.numericSmall.fontFamily,
      color: colors.textSecondary,
      textAlign: 'right',
      minHeight: 20,
      maxWidth: '100%',
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'flex-end',
      maxWidth: '100%',
    },
    symbol: {
      ...textStyles.currencyPrefix,
      color: colors.textTertiary,
      marginRight: spacing.xs + 2,
    },
    amount: {
      ...textStyles.heroAmount,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    hint: {
      ...textStyles.caption,
      color: colors.moneyOut,
      textAlign: 'right',
      minHeight: 16,
      marginBottom: spacing.xs,
    },
    rule: {
      height: 1,
      backgroundColor: colors.ledgerMargin,
    },
    ruleSecond: {
      marginTop: borderWidth.hairline,
    },
  });
