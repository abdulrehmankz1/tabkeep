import { useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { usePulse } from '../lib/usePulse';
import { DoubleRule } from './reports/ledger';
import { borderWidth, radius, spacing, ThemeColors, useTheme } from '../theme';

export function ReportsLoadingSkeleton() {
  const pulse = usePulse();
  const reduceMotion = useReducedMotion();
  const opacity = reduceMotion ? 0.6 : pulse;
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.head}>
        <View style={styles.headText}>
          <Animated.View style={[styles.block, { width: 132, height: 28, opacity }]} />
          <Animated.View style={[styles.block, { width: 96, height: 12, marginTop: spacing.sm, opacity }]} />
        </View>
        <Animated.View style={[styles.stepper, { opacity }]} />
      </View>

      <Animated.View style={[styles.tabs, { opacity }]} />

      <View style={styles.note}>
        <View style={styles.noteTop}>
          <Animated.View style={[styles.block, { width: 88, height: 11, opacity }]} />
          <Animated.View style={[styles.block, { width: 64, height: 11, opacity }]} />
        </View>
        <Animated.View style={[styles.block, { width: 180, height: 40, marginTop: spacing.md, opacity }]} />
        <Animated.View style={[styles.block, { height: 28, marginTop: spacing.md, opacity }]} />
      </View>

      <View style={styles.tiles}>
        {[0, 1].map((i) => (
          <View key={i} style={styles.tile}>
            <Animated.View style={[styles.block, { width: 80, height: 11, opacity }]} />
            <Animated.View style={[styles.block, { width: 104, height: 22, marginTop: spacing.sm + 2, opacity }]} />
          </View>
        ))}
      </View>

      <View style={styles.card}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View key={i} style={[styles.row, i === 3 && styles.rowLast]}>
            <Animated.View style={[styles.chip, { opacity }]} />
            <Animated.View style={[styles.block, { flex: 1, height: 14, opacity }]} />
            <View style={styles.amountCell}>
              <DoubleRule color={colors.ledgerMargin} />
              <Animated.View style={[styles.block, { width: 64, height: 14, opacity }]} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + 4,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      marginBottom: spacing.sm + 4,
    },
    headText: {
      flex: 1,
    },
    stepper: {
      width: 90,
      height: 46,
      borderRadius: radius.md,
      backgroundColor: colors.raised,
    },
    tabs: {
      height: 52,
      borderRadius: radius.md,
      backgroundColor: colors.raised,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    block: {
      backgroundColor: colors.raised,
      borderRadius: radius.xs,
    },
    note: {
      marginTop: spacing.sm + 4,
      padding: spacing.md + 4,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
    },
    noteTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    tiles: {
      flexDirection: 'row',
      gap: spacing.sm + 4,
      marginTop: spacing.sm + 4,
    },
    tile: {
      flex: 1,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
    },
    card: {
      marginTop: spacing.md,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 60,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowLast: {
      borderBottomWidth: 0,
    },
    chip: {
      width: 36,
      height: 36,
      borderRadius: radius.chip,
      backgroundColor: colors.raised,
    },
    amountCell: {
      width: 96,
      alignSelf: 'stretch',
      justifyContent: 'center',
      alignItems: 'flex-end',
      paddingLeft: spacing.sm + borderWidth.margin,
    },
  });
