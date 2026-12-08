import { useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { usePulse } from '../lib/usePulse';
import { borderWidth, minTouchTarget, radius, spacing, ThemeColors, useTheme } from '../theme';

const AMOUNT_COLUMN = 112;

export function HomeLoadingSkeleton() {
  const opacity = usePulse();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Animated.View style={[styles.bar, { width: 180, height: 28, opacity }]} />
        <Animated.View style={[styles.pill, { opacity }]} />
      </View>

      <View style={styles.note}>
        <View style={styles.noteTop}>
          <Animated.View style={[styles.bar, { width: 120, height: 11, opacity }]} />
          <Animated.View style={[styles.bar, { width: 70, height: 11, opacity }]} />
        </View>
        <Animated.View style={[styles.bar, { width: 190, height: 40, opacity, marginVertical: spacing.md }]} />
        <Animated.View style={[styles.strip, { opacity }]} />
        <View style={styles.noteFoot}>
          <Animated.View style={[styles.bar, { width: 64, height: 11, opacity }]} />
          <Animated.View style={[styles.bar, { width: 80, height: 11, opacity }]} />
        </View>
      </View>

      <View style={styles.card}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View key={i} style={[styles.ledgerRow, i === 3 && styles.rowLast]}>
            <Animated.View style={[styles.swatch, { opacity }]} />
            <View style={styles.ledgerBody}>
              <Animated.View style={[styles.bar, { width: '55%', height: 14, opacity }]} />
              <Animated.View style={[styles.bar, { width: `${80 - i * 18}%`, height: 4, opacity }]} />
            </View>
            <View style={styles.amountCol}>
              <Animated.View style={[styles.bar, { width: 70, height: 14, opacity }]} />
            </View>
          </View>
        ))}
      </View>

      <Animated.View style={[styles.stub, { opacity }]} />

      <Animated.View style={[styles.bar, { width: 80, height: 18, opacity, marginTop: spacing.lg, marginBottom: spacing.sm }]} />
      <View style={styles.card}>
        {Array.from({ length: 3 }).map((_, i) => (
          <View key={i} style={[styles.listRow, i === 2 && styles.rowLast]}>
            <Animated.View style={[styles.chip, { opacity }]} />
            <View style={styles.ledgerBody}>
              <Animated.View style={[styles.bar, { width: '70%', height: 15, opacity }]} />
              <Animated.View style={[styles.bar, { width: 56, height: 11, opacity }]} />
            </View>
            <View style={styles.amountCol}>
              <Animated.View style={[styles.bar, { width: 64, height: 14, opacity }]} />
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
      paddingTop: spacing.sm + spacing.xs,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      minHeight: minTouchTarget,
      marginBottom: spacing.sm + spacing.xs,
    },
    pill: {
      width: 80,
      height: 28,
      borderRadius: radius.full,
      backgroundColor: colors.raised,
    },
    note: {
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      paddingTop: spacing.md + spacing.xs,
      paddingHorizontal: spacing.md + spacing.xs,
      paddingBottom: spacing.md,
    },
    noteTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    strip: {
      height: 30,
      borderRadius: radius.stamp,
      backgroundColor: colors.raised,
    },
    noteFoot: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.sm + 2,
    },
    card: {
      marginTop: spacing.sm + spacing.xs,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.sm + spacing.xs,
      paddingVertical: spacing.xs,
    },
    ledgerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: minTouchTarget + spacing.xs,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + spacing.xs,
      minHeight: 60,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowLast: {
      borderBottomWidth: 0,
    },
    swatch: {
      width: 10,
      height: 18,
      borderRadius: radius.xs,
      backgroundColor: colors.raised,
    },
    chip: {
      width: 36,
      height: 36,
      borderRadius: radius.chip,
      backgroundColor: colors.raised,
    },
    ledgerBody: {
      flex: 1,
      gap: spacing.xs + 1,
      paddingVertical: spacing.sm,
    },
    amountCol: {
      width: AMOUNT_COLUMN,
      alignSelf: 'stretch',
      alignItems: 'flex-end',
      justifyContent: 'center',
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
    },
    stub: {
      height: 52,
      marginTop: spacing.md,
      backgroundColor: colors.raised,
    },
    bar: {
      backgroundColor: colors.raised,
      borderRadius: radius.xs,
    },
  });
