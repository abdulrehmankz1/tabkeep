import { Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '../../lib/haptics';
import { controlHeight, radius, spacing, useTheme } from '../../theme';
import { AppText } from '../ui/AppText';
import { useChartTone } from './surface';

export interface RankedBarItem {
  key: string;
  label: string;
  amountText: string;
  percentText: string;
  fraction: number;
  accessibilityLabel?: string;
  onPress?: () => void;
}

export interface RankedBarsProps {
  items: readonly RankedBarItem[];
}

const MIN_FRACTION = 0.02;
const TRACK_HEIGHT = 10;

export function barFraction(fraction: number): number {
  if (!Number.isFinite(fraction)) return MIN_FRACTION;
  return Math.min(1, Math.max(MIN_FRACTION, fraction));
}

export function RankedBars({ items }: RankedBarsProps) {
  const colors = useTheme();
  const tone = useChartTone();
  return (
    <View>
      {items.map((it, i) => {
        const fill = barFraction(it.fraction);
        const onPress = it.onPress;
        return (
          <Pressable
            key={it.key}
            onPress={
              onPress
                ? () => {
                    haptics.tap();
                    onPress();
                  }
                : undefined
            }
            disabled={!onPress}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            accessibilityRole={onPress ? 'button' : 'text'}
            accessibilityLabel={it.accessibilityLabel ?? `${it.label}, ${it.amountText}, ${it.percentText}`}
          >
            <View style={styles.top}>
              <AppText variant="bodyMedium" style={styles.label}>
                {it.label}
              </AppText>
              <AppText variant="numericSmall" tone="secondary" style={styles.percent}>
                {it.percentText}
              </AppText>
              <AppText variant="numeric" style={styles.amount}>
                {it.amountText}
              </AppText>
            </View>
            <View style={[styles.track, { backgroundColor: colors.bgSurfaceAlt }]}>
              <View style={[styles.fill, { flexGrow: fill, backgroundColor: tone(i) }]} />
              <View style={{ flexGrow: 1 - fill, flexBasis: 0 }} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: controlHeight.rowWithMeta,
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.stackGap,
  },
  pressed: { opacity: 0.6 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  label: { flex: 1, minWidth: 0 },
  percent: { flexShrink: 0, textAlign: 'right', marginTop: 2 },
  amount: { flexShrink: 0, minWidth: 72, textAlign: 'right' },
  track: { flexDirection: 'row', height: TRACK_HEIGHT, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { flexBasis: 0, borderRadius: radius.pill },
});
