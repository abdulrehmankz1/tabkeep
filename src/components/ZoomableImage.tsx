import { useEffect, useState } from 'react';
import {
  ImageLoadEventData,
  LayoutChangeEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptics } from '../lib/haptics';
import {
  clampOffset,
  clampValue,
  containedSize,
  DOUBLE_TAP_ZOOM,
  MAX_ZOOM,
  maxOffset,
  MIN_ZOOM,
  zoomAround,
} from '../lib/zoomMath';
import { radius, spacing, textStyles, maxFontScale } from '../theme';
import { useT } from '../i18n';
import { EnterView } from './motion/EnterView';
import { useSystemReduceMotion } from './motion/useSystemReduceMotion';

interface ZoomableImageProps {
  uri: string;
  style?: StyleProp<ViewStyle>;
  /** Locks gestures (e.g. while a scan is processing). */
  disabled?: boolean;
  /** Shows a brief "Pinch to zoom" chip when mounted. */
  showHint?: boolean;
  onHintShown?: () => void;
  accessibilityLabel?: string;
}

const SPRING = { damping: 22, stiffness: 220, mass: 0.6 };
const TIMING = { duration: 260 };
const RUBBER = 0.3;
const HINT_MS = 2000;

export function ZoomableImage({
  uri,
  style,
  disabled = false,
  showHint = false,
  onHintShown,
  accessibilityLabel,
}: ZoomableImageProps) {
  const t = useT();
  const reduceMotion = useSystemReduceMotion();
  const [hintVisible, setHintVisible] = useState(showHint);
  const [zoomLabel, setZoomLabel] = useState<number | null>(null);
  const [shownUri, setShownUri] = useState(uri);
  if (shownUri !== uri) {
    setShownUri(uri);
    setZoomLabel(null);
  }

  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const boxW = useSharedValue(0);
  const boxH = useSharedValue(0);
  const imgW = useSharedValue(0);
  const imgH = useSharedValue(0);
  const pinching = useSharedValue(false);
  const focalX = useSharedValue(0);
  const focalY = useSharedValue(0);

  useEffect(() => {
    scale.set(1);
    tx.set(0);
    ty.set(0);
    imgW.set(0);
    imgH.set(0);
  }, [uri, scale, tx, ty, imgW, imgH]);

  useEffect(() => {
    if (!hintVisible) return;
    const id = setTimeout(() => {
      setHintVisible(false);
      onHintShown?.();
    }, HINT_MS);
    return () => clearTimeout(id);
  }, [hintVisible, onHintShown]);

  useAnimatedReaction(
    () => (scale.get() > 1.05 ? Math.round(scale.get() * 10) / 10 : null),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setZoomLabel, next);
    },
  );

  function onLayout(e: LayoutChangeEvent) {
    boxW.set(e.nativeEvent.layout.width);
    boxH.set(e.nativeEvent.layout.height);
  }

  function onLoad(e: NativeSyntheticEvent<ImageLoadEventData>) {
    imgW.set(e.nativeEvent.source.width);
    imgH.set(e.nativeEvent.source.height);
  }

  const settle = (vx: number, vy: number) => {
    'worklet';
    const content = containedSize(imgW.get(), imgH.get(), boxW.get(), boxH.get());
    const target = clampValue(scale.get(), MIN_ZOOM, MAX_ZOOM);
    let x = tx.get();
    let y = ty.get();
    if (target !== scale.get()) {
      const next = zoomAround(focalX.get(), focalY.get(), x, y, scale.get(), target);
      x = next.x;
      y = next.y;
      scale.set(withTiming(target, TIMING));
    }
    const m = maxOffset(target, content.width, content.height, boxW.get(), boxH.get());
    const inside = Math.abs(x) <= m.x && Math.abs(y) <= m.y;
    if (inside && target > MIN_ZOOM && (vx !== 0 || vy !== 0)) {
      tx.set(withDecay({ velocity: vx, clamp: [-m.x, m.x] }));
      ty.set(withDecay({ velocity: vy, clamp: [-m.y, m.y] }));
      return;
    }
    const c = clampOffset(x, y, target, content.width, content.height, boxW.get(), boxH.get());
    tx.set(withSpring(c.x, SPRING));
    ty.set(withSpring(c.y, SPRING));
  };

  const pinch = Gesture.Pinch()
    .enabled(!disabled)
    .onStart(() => {
      pinching.set(true);
    })
    .onChange((e) => {
      const fx = e.focalX - boxW.get() / 2;
      const fy = e.focalY - boxH.get() / 2;
      const next = clampValue(scale.get() * e.scaleChange, MIN_ZOOM * 0.75, MAX_ZOOM * 1.2);
      const t = zoomAround(fx, fy, tx.get(), ty.get(), scale.get(), next);
      focalX.set(fx);
      focalY.set(fy);
      scale.set(next);
      tx.set(t.x);
      ty.set(t.y);
    })
    .onEnd(() => {
      settle(0, 0);
    })
    .onFinalize(() => {
      pinching.set(false);
    });

  const pan = Gesture.Pan()
    .enabled(!disabled)
    .maxPointers(2)
    .averageTouches(true)
    .onChange((e) => {
      if (scale.get() <= MIN_ZOOM && !pinching.get()) return;
      const content = containedSize(imgW.get(), imgH.get(), boxW.get(), boxH.get());
      const m = maxOffset(scale.get(), content.width, content.height, boxW.get(), boxH.get());
      const nx = tx.get() + e.changeX;
      const ny = ty.get() + e.changeY;
      tx.set(Math.abs(nx) > m.x ? tx.get() + e.changeX * RUBBER : nx);
      ty.set(Math.abs(ny) > m.y ? ty.get() + e.changeY * RUBBER : ny);
    })
    .onEnd((e) => {
      if (pinching.get()) return;
      settle(scale.get() > MIN_ZOOM ? e.velocityX : 0, scale.get() > MIN_ZOOM ? e.velocityY : 0);
    });

  const doubleTap = Gesture.Tap()
    .enabled(!disabled)
    .numberOfTaps(2)
    .maxDistance(16)
    .onEnd((e, success) => {
      if (!success) return;
      if (scale.get() > MIN_ZOOM + 0.01) {
        scale.set(withTiming(MIN_ZOOM, TIMING));
        tx.set(withTiming(0, TIMING));
        ty.set(withTiming(0, TIMING));
        return;
      }
      const content = containedSize(imgW.get(), imgH.get(), boxW.get(), boxH.get());
      const fx = e.x - boxW.get() / 2;
      const fy = e.y - boxH.get() / 2;
      const t = zoomAround(fx, fy, tx.get(), ty.get(), scale.get(), DOUBLE_TAP_ZOOM);
      const c = clampOffset(t.x, t.y, DOUBLE_TAP_ZOOM, content.width, content.height, boxW.get(), boxH.get());
      scale.set(withTiming(DOUBLE_TAP_ZOOM, TIMING));
      tx.set(withTiming(c.x, TIMING));
      ty.set(withTiming(c.y, TIMING));
    });

  const gesture = Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan));

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  function reset() {
    haptics.select();
    scale.set(withTiming(MIN_ZOOM, TIMING));
    tx.set(withTiming(0, TIMING));
    ty.set(withTiming(0, TIMING));
  }

  return (
    <GestureHandlerRootView style={[styles.root, style]}>
      <GestureDetector gesture={gesture}>
        <View style={styles.box} onLayout={onLayout} collapsable={false}>
          <Animated.Image
            source={{ uri }}
            style={[styles.image, imageStyle]}
            resizeMode="contain"
            onLoad={onLoad}
            accessibilityLabel={accessibilityLabel ?? t('logsheets.zoom.label')}
          />
        </View>
      </GestureDetector>
      {hintVisible && !disabled && (
        <EnterView enabled={!reduceMotion} duration={200} style={styles.hint} pointerEvents="none">
          <Text maxFontSizeMultiplier={maxFontScale.label} style={styles.hintText}>{t('logsheets.zoom.hint')}</Text>
        </EnterView>
      )}
      {zoomLabel !== null && !disabled && (
        <EnterView enabled={!reduceMotion} duration={160} style={styles.pill}>
          <Pressable
            onPress={reset}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('logsheets.zoom.resetLabel', { zoom: zoomLabel.toFixed(1) })}
            style={styles.pillInner}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.label} style={styles.pillText}>{zoomLabel.toFixed(1)}x</Text>
            <View style={styles.pillDivider} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.label} style={styles.pillText}>{t('logsheets.zoom.reset')}</Text>
          </Pressable>
        </EnterView>
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  box: { flex: 1 },
  image: { width: '100%', height: '100%' },
  hint: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  hintText: { ...textStyles.label, color: '#FFFFFF' },
  pill: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  pillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 30,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  pillText: { ...textStyles.label, color: '#FFFFFF' },
  pillDivider: { width: 1, height: 12, backgroundColor: 'rgba(255,255,255,0.35)' },
});
