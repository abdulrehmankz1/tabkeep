import { Delete } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { borderWidth, fontFamily, motion, radius, spacing, ThemeColors, useTheme } from '../theme';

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

const TRAVEL = 3;
const RELEASE = { damping: 14, stiffness: 520, mass: 0.5 };

type KeyKind = 'digit' | 'op' | 'fn';

interface NumericKeypadProps {
  onKeyPress: (key: string) => void;
  showOperators?: boolean;
  keyHeight?: number;
}

export function NumericKeypad({ onKeyPress, showOperators = true, keyHeight = 52 }: NumericKeypadProps) {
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
                kind={kind}
                height={keyHeight}
                styles={styles}
                accessibilityLabel={A11Y[key] ? t(A11Y[key]) : key}
                accessibilityHint={key === 'back' ? t('expenses.keypad.clearHint') : undefined}
                onPress={() => handlePress(key)}
                onLongPress={key === 'back' ? handleClear : undefined}
              >
                {key === 'back' ? (
                  <Delete size={22} color={colors.textSecondary} strokeWidth={1.8} />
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
  kind,
  height,
  styles,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  onLongPress,
  children,
}: {
  kind: KeyKind;
  height: number;
  styles: ReturnType<typeof createStyles>;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const depth = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: depth.get() }] }));

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      onPressIn={() => depth.set(reduceMotion ? TRAVEL : withTiming(TRAVEL, { duration: motion.press }))}
      onPressOut={() => depth.set(reduceMotion ? 0 : withSpring(0, RELEASE))}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={[styles.keyWell, { height: height + TRAVEL }]}
    >
      <View style={[styles.keyEdge, { height }]} />
      <Animated.View
        style={[
          styles.keyFace,
          kind === 'op' && styles.opFace,
          kind === 'fn' && styles.fnFace,
          { height },
          faceStyle,
        ]}
      >
        {kind !== 'op' && <View style={styles.keyHighlight} pointerEvents="none" />}
        {children}
      </Animated.View>
    </Pressable>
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
    keyWell: {
      flex: 1,
    },
    keyEdge: {
      position: 'absolute',
      top: TRAVEL,
      left: 0,
      right: 0,
      borderRadius: radius.md,
      backgroundColor: colors.keyEdge,
    },
    keyFace: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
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
    keyHighlight: {
      position: 'absolute',
      top: 0,
      left: spacing.xs,
      right: spacing.xs,
      height: 1,
      backgroundColor: colors.keyHighlight,
    },
    keyText: {
      color: colors.textPrimary,
      fontSize: 22,
      fontFamily: fontFamily.monoMedium,
      fontVariant: ['tabular-nums', 'lining-nums'],
    },
    opText: {
      color: colors.foil,
      fontSize: 24,
    },
  });
