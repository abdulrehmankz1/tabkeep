import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { DoubleRule } from '../src/components/ledger/LedgerList';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import {
  applyKey,
  autoComplete,
  evaluate,
  evaluateLive,
  formatExpression,
  formatNumber,
  MAX_EXPRESSION_LENGTH,
  repeatEquals,
  toAmountRaw,
} from '../src/lib/calculator';
import { useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { safePush } from '../src/lib/navGuard';
import { useCalculatorStore } from '../src/store/useCalculatorStore';
import {
  borderWidth,
  fontFamily,
  minTouchTarget,
  motion,
  radius,
  spacing,
  tabularNums,
  textStyles,
  ThemeColors,
  useTheme,
} from '../src/theme';

type KeyKind = 'digit' | 'operator' | 'action' | 'equals';

interface KeyDef {
  id: string;
  label: string;
  kind: KeyKind;
  a11y: string;
}

const ROWS: KeyDef[][] = [
  [
    { id: 'AC', label: 'AC', kind: 'action', a11y: 'keypad.allClear' },
    { id: '(', label: '(', kind: 'action', a11y: 'keypad.openBracket' },
    { id: ')', label: ')', kind: 'action', a11y: 'keypad.closeBracket' },
    { id: 'back', label: '⌫', kind: 'action', a11y: 'keypad.back' },
  ],
  [
    { id: '7', label: '7', kind: 'digit', a11y: '7' },
    { id: '8', label: '8', kind: 'digit', a11y: '8' },
    { id: '9', label: '9', kind: 'digit', a11y: '9' },
    { id: '÷', label: '÷', kind: 'operator', a11y: 'keypad.divide' },
  ],
  [
    { id: '4', label: '4', kind: 'digit', a11y: '4' },
    { id: '5', label: '5', kind: 'digit', a11y: '5' },
    { id: '6', label: '6', kind: 'digit', a11y: '6' },
    { id: '×', label: '×', kind: 'operator', a11y: 'keypad.times' },
  ],
  [
    { id: '1', label: '1', kind: 'digit', a11y: '1' },
    { id: '2', label: '2', kind: 'digit', a11y: '2' },
    { id: '3', label: '3', kind: 'digit', a11y: '3' },
    { id: '-', label: '−', kind: 'operator', a11y: 'keypad.minus' },
  ],
  [
    { id: '0', label: '0', kind: 'digit', a11y: '0' },
    { id: '.', label: '.', kind: 'digit', a11y: 'keypad.decimal' },
    { id: '%', label: '%', kind: 'action', a11y: 'keypad.percent' },
    { id: '+', label: '+', kind: 'operator', a11y: 'keypad.plus' },
  ],
];

const EQUALS: KeyDef = { id: '=', label: '=', kind: 'equals', a11y: 'keypad.equals' };

function endsOpen(expr: string): boolean {
  return expr === '' || /[+\-×÷(]$/.test(expr);
}

export default function Calculator() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const history = useCalculatorStore((s) => s.history);
  const addEntry = useCalculatorStore((s) => s.addEntry);
  const clearHistory = useCalculatorStore((s) => s.clearHistory);

  const [expr, setExprState] = useState('');
  const [evaluated, setEvaluatedState] = useState(false);
  const exprRef = useRef('');
  const evaluatedRef = useRef(false);
  const setExpr = useCallback((value: string) => {
    exprRef.current = value;
    setExprState(value);
  }, []);
  const setEvaluated = useCallback((value: boolean) => {
    evaluatedRef.current = value;
    setEvaluatedState(value);
  }, []);
  const [lastExpr, setLastExpr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const live = useMemo(() => (evaluated ? null : evaluateLive(expr)), [expr, evaluated]);
  const isPlainNumber = /^-?[0-9.]*$/.test(autoComplete(expr));

  let resultValue: string | null = null;
  if (evaluated) resultValue = expr;
  else if (live?.ok) resultValue = live.value;
  const amountRaw = resultValue ? toAmountRaw(resultValue) : null;

  function handleKey(key: string) {
    haptics.tap();
    setError(null);
    if (key === 'AC') {
      setExpr('');
      setEvaluated(false);
      setLastExpr(null);
      return;
    }
    if (key === '=') {
      handleEquals();
      return;
    }
    let base = exprRef.current;
    if (evaluatedRef.current) {
      if (/^[0-9.(]$/.test(key)) base = '';
      setEvaluated(false);
      setLastExpr(null);
    }
    setExpr(applyKey(base, key));
  }

  function handleEquals() {
    const expr = exprRef.current;
    if (evaluatedRef.current && lastExpr) {
      const repeated = repeatEquals(lastExpr, expr);
      if (!repeated) return;
      const result = evaluate(repeated);
      if (result.ok) {
        addEntry(repeated, result.value);
        setExpr(result.value);
        setLastExpr(repeated);
        haptics.select();
      } else {
        setError(result.error);
        haptics.warning();
      }
      return;
    }
    const completed = autoComplete(expr);
    if (completed === '') return;
    const result = evaluate(completed);
    if (!result.ok) {
      setError(result.error);
      haptics.warning();
      return;
    }
    if (completed !== result.value) addEntry(completed, result.value);
    setExpr(result.value);
    setEvaluated(true);
    setLastExpr(completed);
    haptics.select();
  }

  function reuse(result: string) {
    haptics.select();
    setError(null);
    if (!evaluated && endsOpen(expr) && (expr + result).length <= MAX_EXPRESSION_LENGTH) {
      setExpr(expr + result);
    } else {
      setExpr(result);
    }
    setEvaluated(false);
    setLastExpr(null);
    setShowHistory(false);
  }

  function useInExpense() {
    if (!amountRaw) return;
    haptics.tap();
    safePush({ pathname: '/add-expense', params: { amount: amountRaw } });
  }

  const mainText = evaluated ? formatNumber(expr) : formatExpression(expr) || '0';
  let subText = '';
  let subIsError = false;
  if (error) {
    subText = t(`calculator.err.${error}`);
    subIsError = true;
  } else if (evaluated && lastExpr) {
    subText = `${formatExpression(lastExpr)} =`;
  } else if (live && live.ok && !isPlainNumber) {
    subText = `= ${formatNumber(live.value)}`;
  } else if (live && !live.ok && live.error === 'divide_by_zero') {
    subText = t(`calculator.err.${live.error}`);
    subIsError = true;
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('calculator.title')}
        backLabel={t('calculator.back')}
        right={
          <Pressable
            onPress={() => {
              haptics.select();
              setShowHistory((v) => !v);
            }}
            style={({ pressed }) => [styles.iconBtn, (pressed || showHistory) && styles.iconBtnOn]}
            accessibilityRole="button"
            accessibilityState={{ expanded: showHistory }}
            accessibilityLabel={showHistory ? t('calculator.closeHistory') : t('calculator.openHistory')}
          >
            <Icon name={showHistory ? 'x' : 'clock'} size={20} color={colors.textPrimary} />
          </Pressable>
        }
      />

      <View style={styles.top}>
        {showHistory ? (
          <View style={styles.historyPanel}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle} accessibilityRole="header">
                {t('calculator.recent')}
              </Text>
              {history.length > 0 && (
                <Pressable
                  onPress={() => {
                    haptics.warning();
                    clearHistory();
                  }}
                  style={styles.clearBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.clearText}>{t('calculator.clearHistory')}</Text>
                </Pressable>
              )}
            </View>
            {history.length === 0 ? (
              <Text style={styles.emptyText}>{t('calculator.noHistory')}</Text>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {history.map((entry, index) => (
                  <Pressable
                    key={entry.id}
                    onPress={() => reuse(entry.result)}
                    style={({ pressed }) => [
                      styles.historyRow,
                      index < history.length - 1 && styles.historyRuled,
                      pressed && styles.historyRowPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatExpression(entry.expression)} = ${formatNumber(entry.result)}`}
                  >
                    <Text style={styles.historyExpr} numberOfLines={1}>
                      {formatExpression(entry.expression)}
                    </Text>
                    <View style={styles.historyResultCol}>
                      <Text style={styles.historyResult} numberOfLines={1}>
                        {formatNumber(entry.result)}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        ) : (
          <View style={styles.display}>
            <Text style={[styles.sub, subIsError && styles.subError]} numberOfLines={1}>
              {subText || ' '}
            </Text>
            <Text
              style={styles.main}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.4}
              accessibilityLiveRegion="polite"
            >
              {mainText}
            </Text>
            <View style={styles.rule}>
              <DoubleRule tone="margin" />
            </View>
            <Pressable
              onPress={useInExpense}
              disabled={!amountRaw}
              style={({ pressed }) => [styles.expenseBtn, !amountRaw && styles.expenseBtnDisabled, pressed && styles.expenseBtnPressed]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !amountRaw }}
              accessibilityLabel={t('calculator.useInExpenseA11y')}
            >
              <Icon name="plus" size={16} color={colors.brand} />
              <Text style={styles.expenseBtnText}>{t('calculator.useInExpense')}</Text>
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.pad}>
        {ROWS.map((row, i) => (
          <View key={i} style={styles.padRow}>
            {row.map((def) => (
              <CalcKey key={def.id} def={def} onPress={handleKey} />
            ))}
          </View>
        ))}
        <View style={styles.padRow}>
          <CalcKey def={EQUALS} onPress={handleKey} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const TRAVEL = 3;
const RELEASE = { damping: 14, stiffness: 520, mass: 0.5 };

const CalcKey = memo(function CalcKey({ def, onPress }: { def: KeyDef; onPress: (key: string) => void }) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const reduceMotion = useReducedMotion();
  const depth = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: depth.get() }] }));

  const faceKind =
    def.kind === 'equals' ? styles.eqFace : def.kind === 'operator' ? styles.opFace : def.kind === 'action' ? styles.fnFace : null;
  const fg =
    def.kind === 'equals'
      ? colors.onAccent
      : def.kind === 'operator'
        ? colors.foil
        : def.kind === 'action'
          ? colors.textSecondary
          : colors.textPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={def.a11y.startsWith('keypad.') ? t(def.a11y) : def.a11y}
      onPressIn={() => depth.set(reduceMotion ? TRAVEL : withTiming(TRAVEL, { duration: motion.press }))}
      onPressOut={() => depth.set(reduceMotion ? 0 : withSpring(0, RELEASE))}
      onPress={() => onPress(def.id)}
      style={[styles.keyWell, def.kind === 'equals' && styles.eqWell]}
    >
      <Animated.View style={[styles.keyFace, faceKind, faceStyle]}>
        {def.kind !== 'operator' && def.kind !== 'equals' && <View style={styles.keyHighlight} pointerEvents="none" />}
        <Text
          style={[
            styles.keyText,
            { color: fg },
            def.kind === 'operator' && styles.keyTextOperator,
            def.kind === 'action' && styles.keyTextAction,
            def.kind === 'equals' && styles.keyTextOperator,
          ]}
          allowFontScaling={false}
        >
          {def.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    iconBtn: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: minTouchTarget / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnOn: {
      backgroundColor: colors.raised,
    },
    top: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
    display: {
      flex: 1,
      justifyContent: 'flex-end',
      alignItems: 'flex-end',
      gap: spacing.xs,
      paddingBottom: spacing.md - spacing.xs,
    },
    sub: {
      color: colors.textSecondary,
      fontSize: 18,
      lineHeight: 22,
      fontFamily: fontFamily.monoRegular,
      textAlign: 'right',
      fontVariant: tabularNums.fontVariant,
    },
    subError: {
      color: colors.moneyOut,
      fontFamily: fontFamily.bodyMedium,
    },
    main: {
      color: colors.textPrimary,
      fontSize: 54,
      lineHeight: 62,
      letterSpacing: -1,
      fontFamily: fontFamily.monoSemiBold,
      fontVariant: tabularNums.fontVariant,
      textAlign: 'right',
      alignSelf: 'stretch',
    },
    rule: {
      alignSelf: 'stretch',
      marginTop: spacing.xs,
      marginBottom: spacing.xs,
    },
    expenseBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    expenseBtnPressed: {
      transform: [{ translateY: 2 }],
      boxShadow: 'none',
    },
    expenseBtnDisabled: {
      opacity: 0.4,
      boxShadow: 'none',
    },
    expenseBtnText: {
      color: colors.brand,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    historyPanel: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      paddingHorizontal: spacing.md - spacing.xs,
      paddingTop: spacing.xs,
      marginBottom: spacing.md - spacing.xs,
    },
    historyHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      minHeight: minTouchTarget,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.rule,
    },
    historyTitle: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    clearBtn: {
      minHeight: minTouchTarget,
      justifyContent: 'center',
      paddingLeft: spacing.md,
    },
    clearText: {
      color: colors.moneyOut,
      fontSize: 14,
      fontFamily: fontFamily.bodySemiBold,
    },
    emptyText: {
      ...textStyles.body,
      fontSize: 15,
      color: colors.textTertiary,
      textAlign: 'center',
      marginTop: spacing.lg,
    },
    historyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 52,
      marginHorizontal: -(spacing.md - spacing.xs),
      paddingHorizontal: spacing.md - spacing.xs,
    },
    historyRuled: {
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    historyRowPressed: {
      backgroundColor: colors.raised,
    },
    historyExpr: {
      ...textStyles.numericSmall,
      fontSize: 14,
      flex: 1,
      color: colors.textTertiary,
      textAlign: 'right',
    },
    historyResultCol: {
      alignSelf: 'stretch',
      justifyContent: 'center',
      alignItems: 'flex-end',
      minWidth: 96,
      paddingLeft: spacing.sm,
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
    },
    historyResult: {
      ...textStyles.numeric,
      fontSize: 18,
      fontFamily: fontFamily.monoSemiBold,
      color: colors.textPrimary,
    },
    pad: {
      flex: 1.5,
      maxHeight: 420,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
    },
    padRow: {
      flex: 1,
      flexDirection: 'row',
      gap: spacing.sm,
    },
    keyWell: {
      flex: 1,
      minHeight: minTouchTarget,
      borderRadius: radius.md,
      backgroundColor: colors.keyEdge,
    },
    eqWell: {
      backgroundColor: colors.pressEdge,
    },
    keyFace: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: TRAVEL,
      borderRadius: radius.md,
      backgroundColor: colors.key,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    fnFace: {
      backgroundColor: colors.raised,
    },
    opFace: {
      backgroundColor: colors.foilSoft,
      borderColor: colors.foilSoft,
    },
    eqFace: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    keyHighlight: {
      position: 'absolute',
      top: 0,
      left: spacing.xs,
      right: spacing.xs,
      height: 1,
      backgroundColor: colors.keyHighlight,
    },
    keyText: {
      fontSize: 22,
      fontFamily: fontFamily.monoMedium,
      fontVariant: tabularNums.fontVariant,
    },
    keyTextAction: {
      fontSize: 19,
    },
    keyTextOperator: {
      fontSize: 26,
    },
  });
