import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { borderWidth, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { MoneyText } from './MoneyText';

interface TodayStubProps {
  label: string;
  total: number;
}

export function DashedRule() {
  const colors = useTheme();
  return (
    <Svg width="100%" height={borderWidth.hairline}>
      <Line
        x1="0"
        y1="0.5"
        x2="100%"
        y2="0.5"
        stroke={colors.textTertiary}
        strokeWidth={borderWidth.hairline}
        strokeDasharray="4 3"
      />
    </Svg>
  );
}

export function TodayStub({ label, total }: TodayStubProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.stub} accessible accessibilityRole="summary">
      <DashedRule />
      <View style={styles.inner}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <MoneyText paisas={total} style={styles.value} prefixSize={12} />
      </View>
      <DashedRule />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    stub: {
      marginTop: spacing.md,
      backgroundColor: colors.raised,
    },
    inner: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm + spacing.xs,
      paddingHorizontal: spacing.md,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      flexShrink: 1,
    },
    value: {
      ...textStyles.numericLarge,
      fontSize: 22,
      lineHeight: 26,
      color: colors.textPrimary,
    },
  });
