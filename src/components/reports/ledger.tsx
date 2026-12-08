import { ReactNode, useMemo } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { formatAmount } from '../../lib/money';
import { borderWidth, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';

export function splitAmount(text: string): { sign: string; symbol: string; digits: string } {
  const match = /^(-?)(\S+)\s(.+)$/.exec(text);
  if (!match) return { sign: '', symbol: '', digits: text };
  return { sign: match[1], symbol: match[2], digits: match[3] };
}

export function MoneyText({
  text,
  style,
  size,
  prefixColor,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  size: number;
  prefixColor?: string;
}) {
  const colors = useTheme();
  const { sign, symbol, digits } = splitAmount(text);
  return (
    <Text style={style} accessibilityLabel={text} numberOfLines={1}>
      {symbol ? (
        <Text style={[textStyles.currencyPrefix, { fontSize: Math.max(12, Math.round(size / 2)), color: prefixColor ?? colors.textTertiary }]}>
          {`${symbol} `}
        </Text>
      ) : null}
      {sign}
      {digits}
    </Text>
  );
}

export function Money({
  value,
  style,
  size,
  prefixColor,
}: {
  value: number;
  style?: StyleProp<TextStyle>;
  size: number;
  prefixColor?: string;
}) {
  return <MoneyText text={formatAmount(value)} style={style} size={size} prefixColor={prefixColor} />;
}

export function AmountCell({
  children,
  width = 96,
  style,
}: {
  children: ReactNode;
  width?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();
  return (
    <View style={[styles.amountCell, { minWidth: width }, style]}>
      <DoubleRule color={colors.ledgerMargin} />
      {children}
    </View>
  );
}

export function DoubleRule({ color }: { color: string }) {
  return (
    <>
      <View pointerEvents="none" style={[styles.ruleA, { backgroundColor: color }]} />
      <View pointerEvents="none" style={[styles.ruleB, { backgroundColor: color }]} />
    </>
  );
}

export function Leader() {
  const colors = useTheme();
  return (
    <View style={styles.leader} pointerEvents="none">
      <Svg width="100%" height={2}>
        <Line x1="0" y1="1" x2="100%" y2="1" stroke={colors.textTertiary} strokeWidth={1} strokeDasharray="1,3" />
      </Svg>
    </View>
  );
}

export function DashedLine({ color, opacity = 1 }: { color: string; opacity?: number }) {
  return (
    <Svg width="100%" height={2} opacity={opacity}>
      <Line x1="0" y1="1" x2="100%" y2="1" stroke={color} strokeWidth={1} strokeDasharray="4,4" />
    </Svg>
  );
}

export function CategoryChip({ icon, color, size = 36 }: { icon: IconName; color: string; size?: number }) {
  const colors = useTheme();
  return (
    <View style={[styles.chip, { width: size, height: size, backgroundColor: color }]}>
      <Icon name={icon} size={Math.round(size / 2)} color={colors.onCategory} strokeWidth={1.6} />
    </View>
  );
}

export function SectionHeading({ title, right }: { title: string; right?: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.sectionHead}>
      <Text style={[textStyles.title, { color: colors.textPrimary }]} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  backLabel,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  backLabel: string;
  right?: ReactNode;
}) {
  const colors = useTheme();
  const s = useMemo(() => createHeaderStyles(colors), [colors]);
  return (
    <View style={s.header}>
      <Pressable
        onPress={onBack}
        style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
      >
        <Icon name="chevronleft" size={22} color={colors.textPrimary} strokeWidth={1.6} />
      </Pressable>
      <View style={s.center}>
        <Text style={s.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={s.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      <View style={s.right}>{right}</View>
    </View>
  );
}

export function MonthStepper({
  label,
  canNext,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
}: {
  label?: string;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  prevLabel: string;
  nextLabel: string;
}) {
  const colors = useTheme();
  const s = useMemo(() => createHeaderStyles(colors), [colors]);
  return (
    <View style={s.stepper}>
      <Pressable
        onPress={onPrev}
        style={({ pressed }) => [s.stepBtn, pressed && s.stepPressed]}
        accessibilityRole="button"
        accessibilityLabel={prevLabel}
      >
        <Icon name="chevronleft" size={18} color={colors.textPrimary} strokeWidth={1.6} />
      </Pressable>
      {label ? <Text style={s.stepLabel} numberOfLines={1}>{label}</Text> : null}
      <Pressable
        onPress={onNext}
        disabled={!canNext}
        style={({ pressed }) => [s.stepBtn, pressed && s.stepPressed]}
        accessibilityRole="button"
        accessibilityLabel={nextLabel}
        accessibilityState={{ disabled: !canNext }}
      >
        <Icon name="chevronright" size={18} color={canNext ? colors.textPrimary : colors.border} strokeWidth={1.6} />
      </Pressable>
    </View>
  );
}

export function Guilloche({ color, width = 300, height = 150 }: { color: string; width?: number; height?: number }) {
  const paths = useMemo(() => {
    const out: string[] = [];
    for (let k = 0; k < 10; k++) {
      let d = '';
      for (let x = 0; x <= width; x += 6) {
        const y = height / 2 + Math.sin(x / 34 + k * 0.63) * (height * 0.36) * Math.cos(x / 90 + k * 0.3);
        d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
      }
      out.push(d);
    }
    return out;
  }, [width, height]);
  return (
    <View style={styles.guilloche} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        {paths.map((d, i) => (
          <Path key={i} d={d} stroke={color} strokeWidth={0.8} fill="none" />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  amountCell: {
    flexShrink: 0,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingLeft: spacing.sm + borderWidth.margin,
  },
  ruleA: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 1 },
  ruleB: { position: 'absolute', left: 2, top: 0, bottom: 0, width: 1 },
  leader: {
    flex: 1,
    minWidth: spacing.sm,
    height: 2,
    opacity: 0.6,
    transform: [{ translateY: 4 }],
  },
  chip: {
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 24,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  guilloche: {
    position: 'absolute',
    right: -20,
    top: 0,
    bottom: 0,
    width: '75%',
    opacity: 0.2,
  },
});

const createHeaderStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.sm,
      minHeight: 56,
    },
    iconBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      backgroundColor: colors.raised,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: spacing.xs,
    },
    right: {
      minWidth: 44,
      alignItems: 'flex-end',
    },
    title: {
      ...textStyles.title,
      color: colors.textPrimary,
    },
    subtitle: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: 2,
    },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    stepBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
    },
    stepPressed: {
      backgroundColor: colors.raised,
    },
    stepLabel: {
      ...textStyles.meta,
      color: colors.textPrimary,
      minWidth: 112,
      textAlign: 'center',
    },
  });
