import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { SharedValue, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  displayToPixelCrop,
  fitContain,
  normalizeRotation,
  Rect,
  rotatedSize,
  Rotation,
} from '../lib/cropMath';
import { haptics } from '../lib/haptics';
import { getImageSize, renderPhotoEdit } from '../lib/photoEdit';
import { borderWidth, darkColors, radius, spacing, textStyles, maxFontScale } from '../theme';
import { Icon, IconName } from './icons';
import { useT } from '../i18n';

interface PhotoEditorProps {
  uri: string;
  onCancel: () => void;
  onDone: (uri: string) => void;
}

type HandlePos = 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r';
type Edges = {
  l: SharedValue<number>;
  t: SharedValue<number>;
  r: SharedValue<number>;
  b: SharedValue<number>;
};

const STAGE_PAD = 24;
const MIN_CROP = 64;
const HANDLE = 44;
const HANDLE_SIDES: Record<HandlePos, [boolean, boolean, boolean, boolean]> = {
  tl: [true, true, false, false],
  tr: [false, true, true, false],
  bl: [true, false, false, true],
  br: [false, false, true, true],
  t: [false, true, false, false],
  b: [false, false, false, true],
  l: [true, false, false, false],
  r: [false, false, true, false],
};
const HANDLE_ORDER = Object.keys(HANDLE_SIDES) as HandlePos[];

function clampW(v: number, min: number, max: number) {
  'worklet';
  return Math.min(Math.max(v, min), max);
}

export function PhotoEditor({ uri, onCancel, onDone }: PhotoEditorProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [rotation, setRotation] = useState<Rotation>(0);
  const [saving, setSaving] = useState(false);

  const bx = useSharedValue(0);
  const by = useSharedValue(0);
  const br = useSharedValue(0);
  const bb = useSharedValue(0);
  const cl = useSharedValue(0);
  const ct = useSharedValue(0);
  const cr = useSharedValue(0);
  const cb = useSharedValue(0);
  const start = useSharedValue([0, 0, 0, 0]);

  useEffect(() => {
    let alive = true;
    getImageSize(uri)
      .then((s) => alive && setSize(s))
      .catch(() => {
        haptics.warning();
        onCancel();
      });
    return () => {
      alive = false;
    };
  }, [uri, onCancel]);

  const rotated = size ? rotatedSize(size.width, size.height, rotation) : null;
  const displayed: Rect | null = useMemo(() => {
    if (!rotated) return null;
    const fit = fitContain(
      rotated.width,
      rotated.height,
      stage.width - STAGE_PAD * 2,
      stage.height - STAGE_PAD * 2,
    );
    return { ...fit, x: fit.x + STAGE_PAD, y: fit.y + STAGE_PAD };
  }, [rotated?.width, rotated?.height, stage.width, stage.height]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetCrop = useCallback(() => {
    if (!displayed) return;
    const right = displayed.x + displayed.width;
    const bottom = displayed.y + displayed.height;
    bx.set(displayed.x);
    by.set(displayed.y);
    br.set(right);
    bb.set(bottom);
    cl.set(displayed.x);
    ct.set(displayed.y);
    cr.set(right);
    cb.set(bottom);
  }, [displayed, bx, by, br, bb, cl, ct, cr, cb]);

  useEffect(resetCrop, [resetCrop]);

  const gestures = useMemo(() => {
    const begin = () => {
      'worklet';
      start.set([cl.get(), ct.get(), cr.get(), cb.get()]);
    };
    const edge = ([l, t, r, b]: [boolean, boolean, boolean, boolean]) =>
      Gesture.Pan()
        .minDistance(0)
        .onStart(begin)
        .onUpdate((e) => {
          const [l0, t0, r0, b0] = start.get();
          const minW = Math.min(MIN_CROP, br.get() - bx.get());
          const minH = Math.min(MIN_CROP, bb.get() - by.get());
          if (l) cl.set(clampW(l0 + e.translationX, bx.get(), cr.get() - minW));
          if (r) cr.set(clampW(r0 + e.translationX, cl.get() + minW, br.get()));
          if (t) ct.set(clampW(t0 + e.translationY, by.get(), cb.get() - minH));
          if (b) cb.set(clampW(b0 + e.translationY, ct.get() + minH, bb.get()));
        });
    const move = Gesture.Pan()
      .onStart(begin)
      .onUpdate((e) => {
        const [l0, t0, r0, b0] = start.get();
        const w = r0 - l0;
        const h = b0 - t0;
        const nl = clampW(l0 + e.translationX, bx.get(), br.get() - w);
        const nt = clampW(t0 + e.translationY, by.get(), bb.get() - h);
        cl.set(nl);
        cr.set(nl + w);
        ct.set(nt);
        cb.set(nt + h);
      });
    const handles = {} as Record<HandlePos, ReturnType<typeof Gesture.Pan>>;
    HANDLE_ORDER.forEach((pos) => {
      handles[pos] = edge(HANDLE_SIDES[pos]);
    });
    return { move, handles };
  }, [start, bx, by, br, bb, cl, ct, cr, cb]);

  const dimTop = useAnimatedStyle(() => ({ height: ct.get() }));
  const dimBottom = useAnimatedStyle(() => ({ top: cb.get() }));
  const dimLeft = useAnimatedStyle(() => ({
    top: ct.get(),
    height: cb.get() - ct.get(),
    width: cl.get(),
  }));
  const dimRight = useAnimatedStyle(() => ({
    top: ct.get(),
    height: cb.get() - ct.get(),
    left: cr.get(),
  }));
  const boxStyle = useAnimatedStyle(() => ({
    left: cl.get(),
    top: ct.get(),
    width: cr.get() - cl.get(),
    height: cb.get() - ct.get(),
  }));

  function rotateBy(delta: number) {
    haptics.select();
    setRotation((r) => normalizeRotation(r + delta));
  }

  function handleReset() {
    haptics.tap();
    if (rotation === 0) resetCrop();
    else setRotation(0);
  }

  async function handleDone() {
    if (!rotated || !displayed || saving) return;
    setSaving(true);
    try {
      const box = {
        x: cl.get(),
        y: ct.get(),
        width: cr.get() - cl.get(),
        height: cb.get() - ct.get(),
      };
      const crop = displayToPixelCrop(box, displayed, rotated.width, rotated.height);
      const result = await renderPhotoEdit(uri, rotation, crop, rotated.width, rotated.height);
      haptics.success();
      onDone(result);
    } catch {
      haptics.warning();
      setSaving(false);
    }
  }

  function onStageLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    setStage({ width, height });
  }

  const quarter = rotation % 180 !== 0;
  const imageStyle = displayed && {
    position: 'absolute' as const,
    width: quarter ? displayed.height : displayed.width,
    height: quarter ? displayed.width : displayed.height,
    left: displayed.x + (quarter ? (displayed.width - displayed.height) / 2 : 0),
    top: displayed.y + (quarter ? (displayed.height - displayed.width) / 2 : 0),
    transform: [{ rotate: `${rotation}deg` }],
  };

  const tools: { id: string; icon: IconName; label: string; a11y: string; onPress: () => void }[] = [
    { id: 'left', icon: 'rotateccw', label: t('logsheets.editor.left'), a11y: t('logsheets.editor.rotateLeft'), onPress: () => rotateBy(-90) },
    { id: 'right', icon: 'rotate', label: t('logsheets.editor.right'), a11y: t('logsheets.editor.rotateRight'), onPress: () => rotateBy(90) },
    { id: 'reset', icon: 'sync', label: t('logsheets.zoom.reset'), a11y: t('logsheets.editor.resetEdits'), onPress: handleReset },
  ];

  return (
    <Modal
      visible
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={saving ? () => {} : onCancel}
    >
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
          <Text maxFontSizeMultiplier={maxFontScale.sheetTitle} style={styles.title}>{t('logsheets.editor.title')}</Text>
          <Text style={styles.subtitle}>{t('logsheets.editor.subtitle')}</Text>
        </View>

        <View style={styles.stage} onLayout={onStageLayout}>
          {displayed && imageStyle ? (
            <>
              <Image source={{ uri }} style={imageStyle} resizeMode="contain" />
              <Animated.View pointerEvents="none" style={[styles.dim, styles.dimFull, dimTop]} />
              <Animated.View
                pointerEvents="none"
                style={[styles.dim, styles.dimBottom, dimBottom]}
              />
              <Animated.View pointerEvents="none" style={[styles.dim, styles.dimLeft, dimLeft]} />
              <Animated.View pointerEvents="none" style={[styles.dim, styles.dimRight, dimRight]} />
              <GestureDetector gesture={gestures.move}>
                <Animated.View style={[styles.box, boxStyle]}>
                  <View style={[styles.gridV, { left: '33.33%' }]} />
                  <View style={[styles.gridV, { left: '66.66%' }]} />
                  <View style={[styles.gridH, { top: '33.33%' }]} />
                  <View style={[styles.gridH, { top: '66.66%' }]} />
                </Animated.View>
              </GestureDetector>
              {HANDLE_ORDER.map((pos) => (
                <CropHandle
                  key={pos}
                  pos={pos}
                  gesture={gestures.handles[pos]}
                  edges={{ l: cl, t: ct, r: cr, b: cb }}
                />
              ))}
            </>
          ) : (
            <ActivityIndicator style={StyleSheet.absoluteFill} color={darkColors.textPrimary} />
          )}
        </View>

        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.toolRow}>
            {tools.map((tool) => (
              <Pressable
                key={tool.id}
                style={({ pressed }) => [
                  styles.tool,
                  pressed && styles.pressed,
                  (saving || !size) && styles.disabled,
                ]}
                onPress={tool.onPress}
                disabled={saving || !size}
                accessibilityRole="button"
                accessibilityLabel={
                  tool.a11y
                }
              >
                <Icon name={tool.icon} size={20} color={darkColors.textPrimary} />
                <Text maxFontSizeMultiplier={maxFontScale.label} style={styles.toolText}>{tool.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.actionRow}>
            <Pressable
              style={[styles.secondary, saving && styles.disabled]}
              onPress={onCancel}
              disabled={saving}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.secondaryText}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              style={[styles.primary, !size && styles.disabled]}
              onPress={handleDone}
              disabled={saving || !size}
            >
              {saving ? (
                <ActivityIndicator color={darkColors.onAccent} />
              ) : (
                <>
                  <Icon name="check" size={18} color={darkColors.onAccent} />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.primaryText}>{t('common.done')}</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function CropHandle({
  pos,
  gesture,
  edges,
}: {
  pos: HandlePos;
  gesture: ReturnType<typeof Gesture.Pan>;
  edges: Edges;
}) {
  const { l, t, r, b } = edges;
  const style = useAnimatedStyle(() => {
    const x = pos.includes('l') ? l.get() : pos.includes('r') ? r.get() : (l.get() + r.get()) / 2;
    const y = pos.includes('t') ? t.get() : pos.includes('b') ? b.get() : (t.get() + b.get()) / 2;
    return { transform: [{ translateX: x - HANDLE / 2 }, { translateY: y - HANDLE / 2 }] };
  });
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.handle, style]} hitSlop={4}>
        <View style={HANDLE_MARK[pos]} />
      </Animated.View>
    </GestureDetector>
  );
}

const MARK = 22;
const MARK_W = 3;
const IN = HANDLE / 2 - MARK_W;
const OUT = HANDLE / 2 + MARK_W - MARK;
const markBase = {
  position: 'absolute' as const,
  borderColor: darkColors.textPrimary,
  width: MARK,
  height: MARK,
};
const barH = {
  position: 'absolute' as const,
  backgroundColor: darkColors.textPrimary,
  width: 26,
  height: 4,
  borderRadius: 2,
  left: 9,
  top: 20,
};
const barV = {
  position: 'absolute' as const,
  backgroundColor: darkColors.textPrimary,
  width: 4,
  height: 26,
  borderRadius: 2,
  left: 20,
  top: 9,
};

const HANDLE_MARK = StyleSheet.create({
  tl: { ...markBase, left: IN, top: IN, borderTopWidth: MARK_W, borderLeftWidth: MARK_W },
  tr: { ...markBase, left: OUT, top: IN, borderTopWidth: MARK_W, borderRightWidth: MARK_W },
  bl: { ...markBase, left: IN, top: OUT, borderBottomWidth: MARK_W, borderLeftWidth: MARK_W },
  br: { ...markBase, left: OUT, top: OUT, borderBottomWidth: MARK_W, borderRightWidth: MARK_W },
  t: barH,
  b: barH,
  l: barV,
  r: barV,
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  header: { alignItems: 'center', paddingHorizontal: spacing.md, gap: 2 },
  title: { ...textStyles.sheetTitle, color: darkColors.textPrimary },
  subtitle: { ...textStyles.caption, color: 'rgba(255,255,255,0.65)' },
  stage: { flex: 1, overflow: 'hidden' },
  dim: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.6)' },
  dimFull: { top: 0, left: 0, right: 0 },
  dimBottom: { left: 0, right: 0, bottom: 0 },
  dimLeft: { left: 0 },
  dimRight: { right: 0 },
  box: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)' },
  gridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  gridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  handle: { position: 'absolute', left: 0, top: 0, width: HANDLE, height: HANDLE },
  footer: { paddingHorizontal: spacing.md, gap: spacing.sm + 4 },
  toolRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  tool: {
    flex: 1,
    maxWidth: 110,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: radius.button,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  toolText: { ...textStyles.label, color: darkColors.textPrimary },
  pressed: { opacity: 0.7 },
  actionRow: { flexDirection: 'row', gap: spacing.sm + 4 },
  secondary: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    borderWidth: borderWidth.hairline,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  secondaryText: { ...textStyles.button, color: darkColors.textPrimary, flexShrink: 1 },
  primary: {
    flex: 1.4,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.button,
    backgroundColor: darkColors.accent,
  },
  primaryText: { ...textStyles.button, color: darkColors.onAccent, flexShrink: 1 },
  disabled: { opacity: 0.4 },
});
