import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../../theme';

export interface ReportSparklineProps {
  values: readonly number[];
  width?: number;
  height?: number;
}

export function ReportSparkline({ values, width = 64, height = 24 }: ReportSparklineProps) {
  const colors = useTheme();
  const n = values.length;
  if (n < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pad = 3;
  const pts = values.map((v, i) => [
    pad + (i / (n - 1)) * (width - pad * 2),
    pad + (1 - (v - min) / span) * (height - pad * 2),
  ]);
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[n - 1];

  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={width} height={height}>
        <Path d={d} fill="none" stroke={colors.textTertiary} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={lx} cy={ly} r={3} fill={colors.textPrimary} />
      </Svg>
    </View>
  );
}
