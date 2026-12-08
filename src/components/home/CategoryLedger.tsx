import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useT } from '../../i18n';
import { formatPercent } from '../reports/format';
import { formatAmount } from '../../lib/money';
import { borderWidth, fontSize, minTouchTarget, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { MoneyText } from './MoneyText';
import type { HomeCategory } from './types';

const ease = Easing.bezier(...motion.easing);
export const AMOUNT_COLUMN = 112;

interface CategoryLedgerProps {
  categories: HomeCategory[];
  monthTotal: number;
  selectedName: string | null;
  onSelect: (name: string) => void;
}

export function CategoryLedger({ categories, monthTotal, selectedName, onSelect }: CategoryLedgerProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (categories.length === 0 || monthTotal === 0) return null;

  return (
    <View style={styles.card}>
      {categories.map((c, i) => (
        <Animated.View key={c.name} entering={FadeInDown.duration(420).delay(120 + i * 45)}>
          <LedgerRow
            category={c}
            pct={c.pct}
            share={c.total / monthTotal}
            index={i}
            last={i === categories.length - 1}
            selected={selectedName === c.name}
            dimmed={selectedName !== null && selectedName !== c.name}
            onPress={() => onSelect(c.name)}
          />
        </Animated.View>
      ))}
    </View>
  );
}

interface LedgerRowProps {
  category: HomeCategory;
  pct: number;
  share: number;
  index: number;
  last: boolean;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
}

function LedgerRow({ category, pct, share, index, last, selected, dimmed, onPress }: LedgerRowProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const reduceMotion = useReducedMotion();
  const grow = useSharedValue(reduceMotion ? share : 0);

  useEffect(() => {
    if (reduceMotion) {
      grow.set(share);
      return;
    }
    grow.set(withDelay(150 + index * 45, withTiming(share, { duration: 700, easing: ease })));
  }, [share, index, reduceMotion, grow]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.get() }] }));
  const dimStyle = useAnimatedStyle(
    () => ({ opacity: withTiming(dimmed ? 0.5 : 1, { duration: reduceMotion ? 0 : 200 }) }),
    [dimmed, reduceMotion],
  );

  return (
    <Animated.View style={dimStyle}>
      <Pressable
        style={({ pressed }) => [styles.row, last && styles.rowLast, pressed && styles.rowPressed]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={t('home.segmentLabel', {
          category: category.label,
          amount: formatAmount(category.total),
          pct,
        })}
        accessibilityHint={t('home.focusHint')}
      >
        <View style={[styles.swatch, { backgroundColor: category.color }]} />
        <View style={styles.body}>
          <Text style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
            {category.label}
          </Text>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { backgroundColor: category.color }, barStyle]} />
          </View>
        </View>
        <Text style={styles.pct}>{formatPercent(category.total, category.total, pct)}</Text>
        <View style={styles.amountCol}>
          <MoneyText paisas={category.total} style={styles.amount} prefixSize={fontSize.label - 1} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: spacing.sm + spacing.xs,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.sm + spacing.xs,
      paddingVertical: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: minTouchTarget + spacing.xs,
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowLast: {
      borderBottomWidth: 0,
    },
    rowPressed: {
      backgroundColor: colors.raised,
      borderRadius: radius.md,
    },
    swatch: {
      width: 10,
      height: 18,
      borderRadius: radius.xs,
    },
    body: {
      flex: 1,
      gap: spacing.xs + 1,
      paddingVertical: spacing.sm,
    },
    name: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    nameSelected: {
      ...textStyles.bodyStrong,
    },
    track: {
      height: 4,
      borderRadius: radius.xs,
      backgroundColor: colors.raised,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      width: '100%',
      borderRadius: radius.xs,
      transformOrigin: 'left',
    },
    pct: {
      ...textStyles.numericSmall,
      color: colors.textTertiary,
      minWidth: 36,
      textAlign: 'right',
    },
    amountCol: {
      width: AMOUNT_COLUMN,
      alignSelf: 'stretch',
      justifyContent: 'center',
      paddingLeft: spacing.sm,
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
    },
    amount: {
      ...textStyles.numeric,
      color: colors.textPrimary,
      textAlign: 'right',
    },
  });
