import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { spacing } from '../theme/spacing';
import { useTheme } from '../theme/useTheme';
import { BrandTile, Wordmark } from './Wordmark';

const FADE_IN_MS = 200;
const MARK_MS = 250;
const WORD_DELAY_MS = 80;
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const HOLD_MS = 700;
const FADE_OUT_MS = 200;

export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const colors = useTheme();
  const opacity = useSharedValue(1);
  const reveal = useSharedValue(reduced ? 1 : 0);
  const word = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    const fadeIn = reduced ? 0 : FADE_IN_MS;
    const hold = reduced ? 300 : HOLD_MS;
    reveal.value = reduced ? 1 : withTiming(1, { duration: MARK_MS, easing: EASE });
    word.value = reduced
      ? 1
      : withDelay(WORD_DELAY_MS, withTiming(1, { duration: MARK_MS, easing: EASE }));
    opacity.value = withDelay(
      fadeIn + hold,
      withTiming(0, { duration: reduced ? 0 : FADE_OUT_MS, easing: Easing.out(Easing.quad) }),
    );
    const id = setTimeout(onDone, fadeIn + hold + (reduced ? 0 : FADE_OUT_MS) + 40);
    return () => clearTimeout(id);
  }, [reduced, onDone, opacity, reveal, word]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + reveal.value * 0.08 }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.value,
    transform: [{ translateY: (1 - word.value) * 6 }],
  }));

  return (
    <Animated.View
      style={[styles.root, { backgroundColor: colors.bgPrimary }, style]}
      pointerEvents="auto"
      accessible
      accessibilityLabel="TabKeep"
    >
      <Animated.View style={markStyle}>
        <BrandTile size={72} />
      </Animated.View>
      <Animated.View style={wordStyle}>
        <Wordmark
          size={28}
          color={colors.textPrimary}
          maxFontSizeMultiplier={1}
          style={styles.word}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  word: {
    marginTop: spacing.md,
  },
});
