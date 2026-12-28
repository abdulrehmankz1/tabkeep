import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { radius, useTheme } from '../../theme';

export const GOAL_BAR_HEIGHT = 6;

export function GoalProgressBar({
  fraction,
  color,
  height = GOAL_BAR_HEIGHT,
  style,
  testID,
}: {
  fraction: number;
  color: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const colors = useTheme();
  const clamped = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  return (
    <View
      testID={testID}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { height, backgroundColor: colors.bgSurfaceAlt }, style]}
    >
      <View
        testID={testID ? `${testID}-fill` : undefined}
        style={[styles.fill, { width: `${clamped * 100}%`, backgroundColor: color }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, overflow: 'hidden', alignSelf: 'stretch' },
  fill: { height: '100%', borderRadius: radius.pill },
});
