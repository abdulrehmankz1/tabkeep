import { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useT } from '../i18n';
import { formatAmountExpression, hasOperator, resolveAmount } from '../lib/amountExpression';
import { formatAmount } from '../lib/money';
import { getCurrentCurrency, useSettingsStore } from '../store/useSettingsStore';
import { fontFamily, maxFontScale, spacing, textStyles, ThemeColors, useTheme } from '../theme';

interface ExpressionAmountProps {
  expression: string;
  shakeKey: number;
  compact?: boolean;
}

const PREFIX_SCALE = 0.42;
const HERO_BOOST = 12;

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
  const reduceMotion = useReducedMotion();
  const [shift] = useState(() => new Animated.Value(0));
  const resolved = useMemo(() => resolveAmount(expression), [expression]);
  const showExpression = hasOperator(expression);
  const hint = showExpression && !resolved.ok ? t(`keypad.hint.${resolved.reason}`) : null;
  const paisas = resolved.ok ? resolved.paisas : 0;
  const { symbol, digits } = splitAmount(paisas);
  const empty = expression === '';

  useEffect(() => {
    if (shakeKey === 0 || reduceMotion) return;
    Animated.sequence([
      Animated.timing(shift, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shift, { toValue: -8, duration: 70, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 5, duration: 60, useNativeDriver: true }),
      Animated.timing(shift, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [shakeKey, shift, reduceMotion]);

  return (
    <Animated.View style={[styles.display, { transform: [{ translateX: shift }] }]}>
      {(showExpression || !compact) && (
        <Text
          style={styles.expression}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={maxFontScale.numeric}
        >
          {showExpression ? formatAmountExpression(expression) : ' '}
        </Text>
      )}
      <View
        style={styles.resultRow}
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={formatAmount(paisas)}
      >
        <Text style={styles.symbol} maxFontSizeMultiplier={maxFontScale.currencyPrefix}>
          {symbol}
        </Text>
        <Text
          style={[styles.amount, !compact && styles.amountLarge, empty && styles.amountEmpty]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          maxFontSizeMultiplier={maxFontScale.heroAmount}
        >
          {digits}
        </Text>
      </View>
      <Text style={styles.hint} accessibilityLiveRegion="polite" maxFontSizeMultiplier={maxFontScale.caption}>
        {hint ?? ''}
      </Text>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    display: {
      alignItems: 'center',
      alignSelf: 'stretch',
    },
    expression: {
      ...textStyles.numeric,
      color: colors.textSecondary,
      textAlign: 'center',
      maxWidth: '100%',
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'center',
      maxWidth: '100%',
      gap: spacing.sm,
    },
    symbol: {
      ...textStyles.heroAmount,
      fontSize: Math.round((textStyles.heroAmount.fontSize + HERO_BOOST) * PREFIX_SCALE),
      fontFamily: fontFamily.semiBold,
      lineHeight: undefined,
      letterSpacing: 0,
      color: colors.textSecondary,
    },
    amount: {
      ...textStyles.heroAmount,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    amountLarge: {
      fontFamily: fontFamily.bold,
      fontSize: textStyles.heroAmount.fontSize + HERO_BOOST,
      lineHeight: textStyles.heroAmount.lineHeight + HERO_BOOST,
      letterSpacing: -1,
    },
    amountEmpty: {
      color: colors.textTertiary,
    },
    hint: {
      ...textStyles.caption,
      color: colors.textSecondary,
      textAlign: 'center',
      minHeight: textStyles.caption.lineHeight,
    },
  });
