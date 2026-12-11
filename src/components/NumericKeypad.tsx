import { ReactNode, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';
import { Icon } from './icons';
import { PopPressable } from './motion/PopPressable';

const ROWS = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '-'],
  ['.', '0', 'back', '+'],
];

const OPERATORS = ['+', '-', '×', '÷'];

const LABELS: Record<string, string> = {
  '-': '−',
};

const A11Y: Record<string, string> = {
  back: 'keypad.back',
  '+': 'keypad.plus',
  '-': 'keypad.minus',
  '×': 'keypad.times',
  '÷': 'keypad.divide',
  '.': 'keypad.decimal',
};

export const KEY_HEIGHT = 56;
export const KEY_HEIGHT_COMPACT = 48;
const KEY_PRESS_SCALE = 0.95;

type KeyKind = 'digit' | 'op' | 'fn';

interface NumericKeypadProps {
  onKeyPress: (key: string) => void;
  showOperators?: boolean;
  keyHeight?: number;
}

export function NumericKeypad({ onKeyPress, showOperators = true, keyHeight = KEY_HEIGHT }: NumericKeypadProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  function handlePress(key: string) {
    haptics.tap();
    onKeyPress(key);
  }

  function handleClear() {
    haptics.warning();
    onKeyPress('clear');
  }

  return (
    <View style={styles.grid}>
      {ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((key) => {
            const isOperator = OPERATORS.includes(key);
            if (isOperator && !showOperators) return null;
            const kind: KeyKind = isOperator ? 'op' : key === 'back' ? 'fn' : 'digit';
            return (
              <Key
                key={key}
                height={keyHeight}
                styles={styles}
                accessibilityLabel={A11Y[key] ? t(A11Y[key]) : key}
                accessibilityHint={key === 'back' ? t('expenses.keypad.clearHint') : undefined}
                onPress={() => handlePress(key)}
                onLongPress={key === 'back' ? handleClear : undefined}
              >
                {key === 'back' ? (
                  <Icon name="erase" size={24} color={colors.textPrimary} />
                ) : (
                  <Text style={[styles.keyText, kind === 'op' && styles.opText]} allowFontScaling={false}>
                    {LABELS[key] ?? key}
                  </Text>
                )}
              </Key>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Key({
  height,
  styles,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  onLongPress,
  children,
}: {
  height: number;
  styles: ReturnType<typeof createStyles>;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  children: ReactNode;
}) {
  return (
    <PopPressable
      scaleTo={KEY_PRESS_SCALE}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.keyFace,
        { minHeight: height },
        pressed && styles.keyPressed,
      ]}
    >
      {children}
    </PopPressable>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    grid: {
      gap: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    keyFace: {
      flex: 1,
      minHeight: KEY_HEIGHT_COMPACT,
      borderRadius: radius.key,
      backgroundColor: colors.key,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyPressed: {
      backgroundColor: colors.border,
    },
    keyText: {
      ...textStyles.numericLarge,
      color: colors.textPrimary,
    },
    opText: {
      color: colors.textPrimary,
    },
  });
