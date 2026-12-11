import { useSegments } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { SnackbarItem, useSnackbarStore } from '../../store/useSnackbarStore';
import {
  maxFontScale,
  minTouchTarget,
  navLayout,
  radius,
  shadows,
  spacing,
  textStyles,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import { motionBezier, toastMotion } from '../motion/tokens';
import { useSystemReduceMotion } from '../motion/useSystemReduceMotion';

const ENTER_OFFSET = 12;
const SWIPE_DISMISS = 24;
const MAX_WIDTH = 560;
const EASING = Easing.bezier(...motionBezier);

export function snackbarBottom(insetBottom: number, onTabs: boolean, keyboard: number): number {
  if (keyboard > 0) return keyboard + spacing.sm;
  if (onTabs) return insetBottom + navLayout.barHeight + navLayout.fabLift + spacing.sm;
  return insetBottom + spacing.md;
}

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const shown = Keyboard.addListener(showEvent, (e) => setHeight(e.endCoordinates?.height ?? 0));
    const hidden = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return height;
}

export function Snackbar() {
  const t = useT();
  const colors = useTheme();
  const dark = useResolvedTheme() === 'dark';
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  const keyboard = useKeyboardHeight();
  const reduceMotion = useSystemReduceMotion();
  const current = useSnackbarStore((s) => s.current);
  const hide = useSnackbarStore((s) => s.hide);
  const action = useSnackbarStore((s) => s.action);
  const [shown, setShown] = useState<SnackbarItem | null>(current);
  const [progress] = useState(() => new Animated.Value(current ? 1 : 0));
  const [drag] = useState(() => new Animated.Value(0));
  if (current && current !== shown) setShown(current);

  useEffect(() => {
    const duration = reduceMotion ? 0 : toastMotion.duration;
    if (current) {
      drag.setValue(0);
      progress.setValue(0);
      const anim = Animated.timing(progress, { toValue: 1, duration, easing: EASING, useNativeDriver: true });
      anim.start();
      return () => anim.stop();
    }
    const anim = Animated.timing(progress, { toValue: 0, duration, easing: EASING, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (finished) setShown(null);
    });
    return () => anim.stop();
  }, [current, reduceMotion, progress, drag]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > SWIPE_DISMISS) {
            hide();
            return;
          }
          Animated.timing(drag, { toValue: 0, duration: toastMotion.duration, useNativeDriver: true }).start();
        },
        onPanResponderTerminate: () => drag.setValue(0),
      }),
    [drag, hide],
  );

  if (!shown) return null;

  const onTabs = segments[0] === '(tabs)';
  const bottom = snackbarBottom(insets.bottom, onTabs, keyboard);
  const actionColor = dark ? colors.onBrand : colors.accent;
  const translateY = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [ENTER_OFFSET, 0] }),
    drag,
  );

  function handleAction() {
    haptics.tap();
    action();
  }

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom }]}>
      <Animated.View
        {...pan.panHandlers}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[
          styles.card,
          shadows.floating,
          { backgroundColor: colors.brand, opacity: progress, transform: [{ translateY }] },
        ]}
      >
        <Text
          style={[textStyles.body, styles.message, { color: colors.onBrand }]}
          numberOfLines={2}
          maxFontSizeMultiplier={maxFontScale.body}
        >
          {shown.message}
        </Text>
        {shown.actionLabel ? (
          <Pressable
            onPress={handleAction}
            accessibilityRole="button"
            accessibilityLabel={t('snackbar.undoA11y', { message: shown.message })}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text
              style={[textStyles.button, { color: actionColor }, dark && styles.underline]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              maxFontSizeMultiplier={maxFontScale.button}
            >
              {shown.actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  message: {
    flex: 1,
    paddingVertical: spacing.sm,
  },
  action: {
    minHeight: minTouchTarget,
    minWidth: minTouchTarget,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    maxWidth: '45%',
  },
  pressed: {
    opacity: 0.7,
  },
  underline: {
    textDecorationLine: 'underline',
  },
});
