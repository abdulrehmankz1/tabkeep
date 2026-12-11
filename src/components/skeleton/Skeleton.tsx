import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Animated, DimensionValue, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { radius as radii, textStyles, useTheme } from '../../theme';
import { motionDuration } from '../motion/tokens';
import { useSystemReduceMotion } from '../motion/useSystemReduceMotion';

export const PULSE_MS = 700;
export const PULSE_DIM = 0.4;
export const PULSE_BRIGHT = 0.9;
export const PULSE_STILL = 0.6;

type PulseValue = Animated.Value | number;

const PulseContext = createContext<PulseValue>(PULSE_STILL);

export function useSkeletonPulse(): PulseValue {
  const reduceMotion = useSystemReduceMotion();
  const [value] = useState(() => new Animated.Value(PULSE_DIM));

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: PULSE_BRIGHT, duration: PULSE_MS, useNativeDriver: true }),
        Animated.timing(value, { toValue: PULSE_DIM, duration: PULSE_MS, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value, reduceMotion]);

  return reduceMotion ? PULSE_STILL : value;
}

export function Skeleton({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const pulse = useSkeletonPulse();
  return (
    <PulseContext.Provider value={pulse}>
      <View
        style={style}
        testID={testID}
        accessibilityRole="progressbar"
        accessibilityState={{ busy: true }}
        importantForAccessibility="no-hide-descendants"
      >
        {children}
      </View>
    </PulseContext.Provider>
  );
}

export interface BoneProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  circle?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Bone({ width, height = 12, radius = radii.xs, circle, style, testID }: BoneProps) {
  const colors = useTheme();
  const opacity = useContext(PulseContext);
  const size = circle ? { width: circle, height: circle, borderRadius: radii.full } : { width, height, borderRadius: radius };
  return (
    <Animated.View
      testID={testID}
      style={[size, { backgroundColor: colors.bgSurfaceAlt, opacity }, style]}
    />
  );
}

export type BoneTextVariant = keyof typeof textStyles;

const TEXT_FILL = 0.72;

export function TextBone({
  variant,
  width,
  style,
  testID,
}: {
  variant: BoneTextVariant;
  width: DimensionValue;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const type = textStyles[variant] as { fontSize: number; lineHeight?: number };
  const lineHeight = type.lineHeight ?? Math.round(type.fontSize * 1.3);
  return (
    <View style={[styles.textLine, { height: lineHeight, width }, style]} testID={testID}>
      <Bone width="100%" height={Math.round(type.fontSize * TEXT_FILL)} />
    </View>
  );
}

export function SkeletonSwap({
  loading,
  skeleton,
  children,
  style,
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduceMotion = useSystemReduceMotion();
  const [fade] = useState(() => new Animated.Value(1));
  const [ghost, setGhost] = useState(false);
  const [prev, setPrev] = useState(loading);

  if (prev !== loading) {
    setPrev(loading);
    const nextGhost = !loading && !reduceMotion;
    if (nextGhost) fade.setValue(0);
    setGhost(nextGhost);
  }

  useEffect(() => {
    if (!ghost) return;
    const anim = Animated.timing(fade, {
      toValue: 1,
      duration: motionDuration.slow,
      useNativeDriver: true,
    });
    const finish = () => {
      fade.setValue(1);
      setGhost(false);
    };
    anim.start(finish);
    const fallback = setTimeout(finish, motionDuration.slow + 100);
    return () => {
      clearTimeout(fallback);
      anim.stop();
    };
  }, [ghost, fade]);

  if (loading) return <View style={[styles.fill, style]}>{skeleton}</View>;

  return (
    <View style={[styles.fill, style]}>
      <Animated.View style={[styles.fill, { opacity: fade }]}>{children}</Animated.View>
      {ghost ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: Animated.subtract(1, fade) }]}
        >
          {skeleton}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  textLine: { justifyContent: 'center' },
});
