import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { AUTO_CONFIG, AutoPhase } from '../lib/autoCapture';
import { darkColors, radius, spacing, textStyles, maxFontScale } from '../theme';
import { useT } from '../i18n';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING = 88;
const STROKE = 4;
const R = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

// Countdown ring drawn around the shutter while an auto capture is pending.
export function AutoCaptureRing({ active }: { active: boolean }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;
    if (active) {
      progress.value = withTiming(1, { duration: AUTO_CONFIG.countdownMs, easing: Easing.linear });
    }
  }, [active, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRC * (1 - progress.value),
  }));

  if (!active) return null;
  return (
    <View pointerEvents="none" style={styles.ring}>
      <Svg width={RING} height={RING}>
        <AnimatedCircle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          stroke={darkColors.moneyIn}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${CIRC} ${CIRC}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
    </View>
  );
}

export function AutoCaptureChip({ phase }: { phase: AutoPhase }) {
  const t = useT();
  const warn = phase === 'blurry';
  const go = phase === 'countdown' || phase === 'capture';
  return (
    <View
      style={[styles.chip, warn && styles.chipWarn, go && styles.chipGo]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.dot, warn && styles.dotWarn, go && styles.dotGo]} />
      <Text maxFontSizeMultiplier={maxFontScale.label} style={styles.chipText}>{t(`logsheets.auto.${phase === 'capture' ? 'countdown' : ['probing', 'blurry', 'countdown'].includes(phase) ? phase : 'idle'}`)}</Text>
    </View>
  );
}

export function AutoToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <Pressable
      style={[styles.toggle, on && styles.toggleOn]}
      onPress={onToggle}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={t('logsheets.auto.label')}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.label} style={[styles.toggleText, on && styles.toggleTextOn]}>{t('logsheets.auto.short')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    width: RING,
    height: RING,
    top: '50%',
    left: '50%',
    marginTop: -RING / 2,
    marginLeft: -RING / 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radius.full,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm + 4,
  },
  chipWarn: { backgroundColor: 'rgba(120,53,15,0.75)' },
  chipGo: { backgroundColor: 'rgba(20,83,45,0.8)' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.7)' },
  dotWarn: { backgroundColor: darkColors.warning },
  dotGo: { backgroundColor: darkColors.accent },
  chipText: { ...textStyles.label, color: '#FFFFFF' },
  toggle: {
    height: 38,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  toggleOn: { backgroundColor: darkColors.accent },
  toggleText: { ...textStyles.label, color: '#FFFFFF' },
  toggleTextOn: { color: darkColors.onAccent },
});
