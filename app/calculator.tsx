import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton, AppText, Card, GroupHeader, IconButton, Row, ScreenHeader } from '../src/components/ui';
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
import { maxFontScale, radius, spacing, tabularNums, textStyles, ThemeColors, useTheme } from '../src/theme';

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
        titleRole="title"
        backLabel={t('calculator.back')}
        right={
          <IconButton
            icon={showHistory ? 'x' : 'history'}
            iconSize={22}
            onPress={() => {
              haptics.select();
              setShowHistory((v) => !v);
            }}
            accessibilityLabel={showHistory ? t('calculator.closeHistory') : t('calculator.openHistory')}
          />
        }
      />

      <View style={styles.top}>
        {showHistory ? (
          <View style={styles.historyPanel}>
            <GroupHeader
              title={t('calculator.recent')}
              right={
                history.length > 0 ? (
                  <ActionButton
                    size="sm"
                    variant="danger"
                    label={t('calculator.clearHistory')}
                    onPress={() => {
                      haptics.warning();
                      clearHistory();
                    }}
                  />
                ) : undefined
              }
            />
            {history.length === 0 ? (
              <AppText variant="caption" tone="tertiary" align="center" style={styles.emptyText}>
                {t('calculator.noHistory')}
              </AppText>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Card>
                  {history.map((entry) => (
                    <Row
                      key={entry.id}
                      title={formatNumber(entry.result)}
                      meta={formatExpression(entry.expression)}
                      chevron={false}
                      onPress={() => reuse(entry.result)}
                      accessibilityLabel={`${formatExpression(entry.expression)} = ${formatNumber(entry.result)}`}
                    />
                  ))}
                </Card>
              </ScrollView>
            )}
          </View>
        ) : (
          <View style={styles.display}>
            <Text
              style={[styles.sub, { color: subIsError ? colors.moneyOut : colors.textSecondary }]}
              maxFontSizeMultiplier={maxFontScale.numericSmall}
            >
              {subText || ' '}
            </Text>
            <Text
              style={styles.main}
              maxFontSizeMultiplier={maxFontScale.display}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.4}
              accessibilityLiveRegion="polite"
            >
              {mainText}
            </Text>
            <ActionButton
              label={t('calculator.useInExpense')}
              accessibilityLabel={t('calculator.useInExpenseA11y')}
              icon="plus"
              disabled={!amountRaw}
              onPress={useInExpense}
              style={styles.useBtn}
            />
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

const CalcKey = memo(function CalcKey({ def, onPress }: { def: KeyDef; onPress: (key: string) => void }) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const equals = def.kind === 'equals';
  const fg = equals ? colors.bgPrimary : def.kind === 'action' ? colors.textSecondary : colors.textPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={def.a11y.startsWith('keypad.') ? t(def.a11y) : def.a11y}
      onPress={() => onPress(def.id)}
      style={({ pressed }) => [
        styles.key,
        equals && styles.keyEquals,
        def.kind === 'operator' && styles.keyOperator,
        pressed && styles.keyPressed,
      ]}
    >
      <Text
        style={[def.kind === 'operator' || equals ? styles.keyTextOperator : styles.keyText, { color: fg }]}
        maxFontSizeMultiplier={maxFontScale.numericMedium}
      >
        {def.label}
      </Text>
    </Pressable>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bgPrimary,
    },
    top: {
      flex: 1,
      paddingHorizontal: spacing.screen,
    },
    display: {
      flex: 1,
      justifyContent: 'flex-end',
      alignItems: 'flex-end',
      gap: spacing.xs,
      paddingBottom: spacing.md,
    },
    sub: {
      ...textStyles.numericSmall,
      fontVariant: tabularNums.fontVariant,
      textAlign: 'right',
    },
    main: {
      ...textStyles.display,
      color: colors.textPrimary,
      textAlign: 'right',
      alignSelf: 'stretch',
    },
    useBtn: {
      alignSelf: 'stretch',
      marginTop: spacing.sm,
    },
    historyPanel: {
      flex: 1,
      paddingBottom: spacing.md,
    },
    emptyText: {
      marginTop: spacing.lg,
    },
    pad: {
      flex: 1.5,
      maxHeight: 420,
      paddingHorizontal: spacing.screen,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
    },
    padRow: {
      flex: 1,
      flexDirection: 'row',
      gap: spacing.sm,
    },
    key: {
      flex: 1,
      minHeight: 48,
      borderRadius: radius.card,
      backgroundColor: colors.key,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyOperator: {
      backgroundColor: colors.bgSurface,
    },
    keyEquals: {
      backgroundColor: colors.textPrimary,
      borderRadius: radius.button,
    },
    keyPressed: {
      opacity: 0.6,
    },
    keyText: {
      ...textStyles.numericLarge,
    },
    keyTextOperator: {
      ...textStyles.numericLarge,
    },
  });
