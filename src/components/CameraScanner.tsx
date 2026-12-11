import { CameraView, FlashMode, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAutoPref, MinText, RECEIPT_MIN_TEXT, setAutoPref } from '../lib/autoCapture';
import { haptics } from '../lib/haptics';
import { renderPhotoEdit } from '../lib/photoEdit';
import { useAutoCapture } from '../lib/useAutoCapture';
import { borderWidth, darkColors, radius, spacing, textStyles, maxFontScale } from '../theme';
import { AutoCaptureChip, AutoCaptureRing, AutoToggle } from './AutoCaptureUI';
import { Icon } from './icons';
import { PhotoEditor } from './PhotoEditor';
import { ZoomableImage } from './ZoomableImage';
import { useT } from '../i18n';
import { safeBack } from '../lib/navGuard';

export interface ScanFailure {
  title: string;
  body: string;
  retryable?: boolean;
}

type FlashSetting = 'off' | 'auto' | 'on' | 'torch';
const FLASH_ORDER: FlashSetting[] = ['off', 'auto', 'on', 'torch'];
const FLASH_KEYS: Record<FlashSetting, string> = {
  off: 'logsheets.camera.flashOff',
  auto: 'logsheets.camera.flashAuto',
  on: 'logsheets.camera.flashOn',
  torch: 'logsheets.camera.lightOn',
};

interface CameraScannerProps {
  title: string;
  helperText: string;
  tips?: string[];
  permissionBody: string;
  fallbackFailure: ScanFailure;
  processingText?: string;
  frame?: { widthRatio: number; heightRatio: number };
  /** setProgress lets the handler replace processingText with live status. */
  onImage: (
    uri: string,
    setProgress: (text: string) => void,
  ) => Promise<true | ScanFailure | false>;
  onManual: () => void;
  /** Batch mode: confirmed shots return to the camera; Done (with last thumbnail) finishes. */
  batch?: { count: number; lastUri?: string; onDone: () => void };
  /** Auto capture starts on/off; the user's toggle is remembered per session under autoCaptureId. */
  autoCaptureDefault?: boolean;
  autoCaptureId?: string;
  /** Text a probe frame must show before auto capture fires. */
  autoCaptureMinText?: MinText;
}

export function CameraScanner({
  title,
  helperText,
  tips = [],
  permissionBody,
  fallbackFailure,
  processingText,
  frame = { widthRatio: 0.78, heightRatio: 0.46 },
  onImage,
  onManual,
  batch,
  autoCaptureDefault = false,
  autoCaptureId = title,
  autoCaptureMinText = RECEIPT_MIN_TEXT,
}: CameraScannerProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [processing, setProcessing] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [failure, setFailure] = useState<ScanFailure | null>(null);
  const [flash, setFlash] = useState<FlashSetting>('off');
  const [tipIndex, setTipIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [zoomHintSeen, setZoomHintSeen] = useState(false);
  const busyRef = useRef(false);
  const capturingRef = useRef(false);
  const doneRef = useRef(false);
  const [autoOn, setAutoOn] = useState(() => getAutoPref(autoCaptureId, autoCaptureDefault));
  const auto = useAutoCapture({
    enabled: autoOn,
    active: !!permission?.granted && !processing && !preview && !failure && !editorOpen,
    cameraRef,
    busyRef: capturingRef,
    minText: autoCaptureMinText,
    onCapture: handleCapture,
  });
  const showAuto = autoOn && auto.running;
  const scanLine = useSharedValue(0);

  // Frame sits between the top bar and the helper text + bottom controls.
  const topReserve = insets.top + 64;
  const bottomReserve = insets.bottom + BOTTOM_BAR_H + HELPER_H;
  const availH = Math.max(120, screenH - topReserve - bottomReserve);
  const frameW = screenW * frame.widthRatio;
  const frameH = Math.min(screenH * frame.heightRatio, availH);
  const frameTop = topReserve + (availH - frameH) / 2;
  const frameLeft = (screenW - frameW) / 2;

  useFocusEffect(
    useCallback(() => {
      if (!doneRef.current) return;
      doneRef.current = false;
      busyRef.current = false;
      setProcessing(false);
      setPreview(null);
      setEditorOpen(false);
    }, []),
  );

  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [processing]);

  useEffect(() => {
    if (tips.length < 2) return;
    const id = setInterval(() => setTipIndex((i) => (i + 1) % tips.length), 3500);
    return () => clearInterval(id);
  }, [tips.length]);

  useEffect(() => {
    if (processing) {
      scanLine.value = 0;
      scanLine.value = withRepeat(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      cancelAnimation(scanLine);
    }
  }, [processing, scanLine]);

  const previewH = screenH - insets.top - insets.bottom - 64 - PREVIEW_BOTTOM;
  const previewScanStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLine.value * (previewH - 4) }],
  }));
  const scanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLine.value * (frameH - 4) }],
  }));

  async function processImage(uri: string) {
    if (busyRef.current || rotating) return;
    busyRef.current = true;
    setElapsed(0);
    setProgressText(null);
    setProcessing(true);
    try {
      const result = await onImage(uri, (text) => {
        if (busyRef.current) setProgressText(text);
      });
      if (result === true && batch) {
        haptics.success();
        setPreview(null);
        setProcessing(false);
        busyRef.current = false;
        return;
      }
      if (result === true) {
        // Keep the busy overlay while navigating away; reset on refocus.
        doneRef.current = true;
        return;
      }
      haptics.warning();
      setFailure(result || fallbackFailure);
    } catch {
      haptics.warning();
      setFailure(fallbackFailure);
    }
    setProcessing(false);
    busyRef.current = false;
  }

  async function handleCapture() {
    if (busyRef.current || capturingRef.current || !cameraRef.current) return;
    capturingRef.current = true;
    haptics.tap();
    try {
      await auto.settle();
      if (!cameraRef.current) return;
      const photo = await cameraRef.current.takePictureAsync({ quality: 1, shutterSound: false });
      if (photo?.uri) setPreview(photo.uri);
    } catch {
      haptics.warning();
      setFailure(fallbackFailure);
    } finally {
      capturingRef.current = false;
    }
  }

  async function handlePickFromGallery() {
    if (busyRef.current || capturingRef.current) return;
    capturingRef.current = true;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
      if (!result.canceled && result.assets[0]) {
        setFailure(null);
        setPreview(result.assets[0].uri);
      }
    } catch {
      haptics.warning();
      setFailure(fallbackFailure);
    } finally {
      capturingRef.current = false;
    }
  }

  function handlePermission() {
    if (permission && !permission.canAskAgain) Linking.openSettings();
    else requestPermission();
  }

  // Same photo, new attempt: for failures caused by the network or AI limits, not the picture.
  function handleTryAgain() {
    haptics.tap();
    setFailure(null);
    if (preview) processImage(preview);
  }

  function handleRetake() {
    haptics.tap();
    setFailure(null);
    setPreview(null);
  }

  async function handleQuickRotate() {
    if (!preview || busyRef.current || rotating) return;
    haptics.select();
    setRotating(true);
    try {
      setPreview(await renderPhotoEdit(preview, 90));
    } catch {
      haptics.warning();
    } finally {
      setRotating(false);
    }
  }

  function handleOpenEditor() {
    if (busyRef.current || rotating) return;
    haptics.tap();
    setEditorOpen(true);
  }

  const markZoomHintSeen = useCallback(() => setZoomHintSeen(true), []);
  const closeEditor = useCallback(() => setEditorOpen(false), []);
  const applyEdit = useCallback((uri: string) => {
    setPreview(uri);
    setEditorOpen(false);
  }, []);

  function toggleAuto() {
    haptics.select();
    setAutoOn((on) => {
      setAutoPref(autoCaptureId, !on);
      return !on;
    });
  }

  function cycleFlash() {
    haptics.select();
    setFlash((f) => FLASH_ORDER[(FLASH_ORDER.indexOf(f) + 1) % FLASH_ORDER.length]);
  }

  if (!permission) return <View style={styles.screen} />;

  const editLocked = processing || rotating;

  const statusText = progressText ?? processingText ?? t('logsheets.camera.reading');
  const busyLabel = elapsed >= 3 ? `${statusText} ${elapsed}s` : statusText;
  const busyHint =
    elapsed >= 6 ? t('logsheets.camera.stillWorking') : t('logsheets.camera.keepOpen');

  const previewLayer = preview && (
    <View style={styles.previewLayer}>
      <View
        style={[
          styles.previewImageWrap,
          { marginTop: insets.top + 64, marginBottom: insets.bottom + PREVIEW_BOTTOM },
        ]}
      >
        <ZoomableImage
          uri={preview}
          style={styles.previewImage}
          disabled={processing || editorOpen}
          showHint={!zoomHintSeen}
          onHintShown={markZoomHintSeen}
        />
        {processing && (
          <Animated.View
            pointerEvents="none"
            style={[styles.scanLine, styles.previewScanLine, previewScanStyle]}
          />
        )}
      </View>
      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <Pressable
          style={[styles.roundButton, processing && styles.disabled]}
          onPress={handleRetake}
          disabled={processing}
          hitSlop={10}
          accessibilityLabel={t('logsheets.camera.retake')}
        >
          <Icon name="chevronleft" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>
          {processing ? t('logsheets.camera.readingPhoto') : t('logsheets.camera.preview')}
        </Text>
        <View style={{ width: 38 }} />
      </View>
      <View style={[styles.previewActions, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View
          style={[styles.previewTools, processing && styles.hidden]}
          pointerEvents={processing ? 'none' : 'auto'}
        >
          <Pressable
            style={[styles.previewTool, editLocked && styles.disabled]}
            onPress={handleQuickRotate}
            disabled={editLocked}
            accessibilityRole="button"
            accessibilityLabel={t('logsheets.camera.rotate90')}
          >
            {rotating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Icon name="rotate" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.previewToolText}>{t('logsheets.camera.rotate')}</Text>
          </Pressable>
          <Pressable
            style={[styles.previewTool, editLocked && styles.disabled]}
            onPress={handleOpenEditor}
            disabled={editLocked}
            accessibilityRole="button"
            accessibilityLabel={t('logsheets.camera.editPhoto')}
          >
            <Icon name="crop" size={18} color="#FFFFFF" />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.previewToolText}>{t('common.edit')}</Text>
          </Pressable>
        </View>
        <View style={styles.previewRow}>
          {processing ? (
            <View style={styles.previewBusy} accessibilityLiveRegion="polite">
              <ActivityIndicator color="#FFFFFF" />
              <View style={styles.previewBusyTextWrap}>
                <Text style={styles.previewBusyText} numberOfLines={2}>
                  {busyLabel}
                </Text>
                <Text style={styles.previewBusyHint} numberOfLines={1}>
                  {busyHint}
                </Text>
              </View>
            </View>
          ) : (
            <>
              <Pressable
                style={[styles.previewSecondary, rotating && styles.disabled]}
                onPress={handleRetake}
                disabled={rotating}
              >
                <Icon name="camera" size={18} color="#FFFFFF" />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.previewSecondaryText}>{t('logsheets.camera.retakeShort')}</Text>
              </Pressable>
              <Pressable
                style={[styles.previewPrimary, rotating && styles.disabled]}
                onPress={() => processImage(preview)}
                disabled={rotating}
              >
                <Icon name="check" size={18} color={darkColors.onAccent} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.previewPrimaryText}>{t('logsheets.camera.usePhoto')}</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
      {editorOpen && <PhotoEditor uri={preview} onCancel={closeEditor} onDone={applyEdit} />}
    </View>
  );

  const failureDialog = failure && (
    <View style={styles.dialogOverlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setFailure(null)} />
      <View style={styles.dialogCard}>
        <View style={styles.dialogIconWrap}>
          <Icon name="warntri" size={24} color={darkColors.warning} />
        </View>
        <Text style={styles.dialogTitle}>{failure.title}</Text>
        <Text style={styles.dialogBody}>{failure.body}</Text>
        {failure.retryable && preview ? (
          <>
            <Pressable style={styles.dialogPrimary} onPress={handleTryAgain}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.dialogPrimaryText}>{t('common.tryAgainButton')}</Text>
            </Pressable>
            <Pressable style={[styles.dialogSecondary, styles.dialogSpaced]} onPress={handleRetake}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.dialogSecondaryText}>{t('logsheets.camera.retake')}</Text>
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.dialogPrimary} onPress={handleRetake}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.dialogPrimaryText}>{t('logsheets.camera.retake')}</Text>
          </Pressable>
        )}
        <Pressable style={styles.dialogSecondary} onPress={onManual}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.dialogSecondaryText}>{t('logsheets.manual')}</Text>
        </Pressable>
      </View>
    </View>
  );

  if (!permission.granted) {
    return (
      <View style={[styles.screen, styles.permissionWrap]}>
        <StatusBar style="light" />
        <View style={styles.permissionIconWrap}>
          <Icon name="camera" size={26} color={darkColors.textSecondary} />
        </View>
        <Text maxFontSizeMultiplier={maxFontScale.title} style={styles.permissionTitle}>{t('account.profile.cameraTitle')}</Text>
        <Text style={styles.permissionBody}>{permissionBody}</Text>
        <Pressable style={styles.permissionButton} onPress={handlePermission}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.permissionButtonText}>
            {permission.canAskAgain ? t('logsheets.camera.grant') : t('logsheets.camera.openSettings')}
          </Text>
        </Pressable>
        <Pressable onPress={handlePickFromGallery} hitSlop={8}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.permissionLink}>{t('logsheets.camera.galleryInstead')}</Text>
        </Pressable>
        <Pressable onPress={() => safeBack()} hitSlop={8}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.permissionLink}>{t('common.cancel')}</Text>
        </Pressable>
        {previewLayer}
        {failureDialog}
      </View>
    );
  }

  const flashMode: FlashMode = flash === 'torch' ? 'off' : flash;
  const flashActive = flash !== 'off';

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash={flashMode}
        enableTorch={flash === 'torch'}
        autofocus="on"
      />

      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[styles.dim, { top: 0, left: 0, right: 0, height: frameTop }]} />
        <View style={[styles.dim, { top: frameTop + frameH, left: 0, right: 0, bottom: 0 }]} />
        <View style={[styles.dim, { top: frameTop, left: 0, width: frameLeft, height: frameH }]} />
        <View style={[styles.dim, { top: frameTop, right: 0, width: frameLeft, height: frameH }]} />
        <View
          style={{
            position: 'absolute',
            top: frameTop,
            left: frameLeft,
            width: frameW,
            height: frameH,
          }}
        >
          <View style={[styles.corner, styles.cornerTL]} />
          <View style={[styles.corner, styles.cornerTR]} />
          <View style={[styles.corner, styles.cornerBL]} />
          <View style={[styles.corner, styles.cornerBR]} />
          {processing && <Animated.View style={[styles.scanLine, scanLineStyle]} />}
        </View>
        <View style={[styles.helperWrap, { top: frameTop + frameH + spacing.md }]}>
          <Text style={styles.helperText}>{processing ? statusText : helperText}</Text>
          {!processing && showAuto && <AutoCaptureChip phase={auto.phase} />}
          {!processing && !showAuto && tips.length > 0 && (
            <View style={styles.tipChip}>
              <Icon name="info" size={13} color="#FFFFFF" />
              <Text style={styles.tipText}>{tips[tipIndex]}</Text>
            </View>
          )}
        </View>
      </View>

      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <Pressable
          style={styles.roundButton}
          onPress={batch && batch.count > 0 ? batch.onDone : () => safeBack()}
          hitSlop={10}
          accessibilityLabel={t('common.close')}
        >
          <Icon name="x" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.topActions}>
          {auto.available && <AutoToggle on={autoOn} onToggle={toggleAuto} />}
          <Pressable
            style={[styles.flashButton, flashActive && styles.flashButtonActive]}
            onPress={cycleFlash}
            hitSlop={10}
            accessibilityLabel={t('logsheets.camera.flash', { mode: t(FLASH_KEYS[flash]) })}
          >
            <Icon name="zap" size={16} color={flashActive ? darkColors.onAccent : '#FFFFFF'} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.label} style={[styles.flashText, flashActive && styles.flashTextActive]}>
              {t(FLASH_KEYS[flash])}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Pressable
          style={styles.sideButton}
          onPress={handlePickFromGallery}
          disabled={processing}
          accessibilityLabel={t('logsheets.camera.pickGallery')}
        >
          <Icon name="image" size={22} color="#FFFFFF" />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.sideLabel}>{t('account.profile.gallery')}</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.shutter, pressed && styles.shutterPressed]}
          onPress={handleCapture}
          disabled={processing}
          accessibilityLabel={t('logsheets.camera.takePhoto')}
        >
          {processing ? (
            <ActivityIndicator color={darkColors.onAccent} />
          ) : (
            <View style={styles.shutterInner} />
          )}
          <AutoCaptureRing active={showAuto && (auto.phase === 'countdown' || auto.phase === 'capture')} />
        </Pressable>
        {batch ? (
          <Pressable
            style={[styles.sideButton, batch.count === 0 && styles.disabled]}
            onPress={batch.onDone}
            disabled={processing || batch.count === 0}
            accessibilityLabel={t('logsheets.camera.doneLabel', { count: batch.count })}
          >
            <View style={styles.batchThumbWrap}>
              {batch.lastUri ? (
                <Image source={{ uri: batch.lastUri }} style={styles.batchThumb} resizeMethod="resize" />
              ) : (
                <Icon name="check" size={22} color="#FFFFFF" />
              )}
              {batch.count > 0 && (
                <View style={styles.batchBadge}>
                  <Text maxFontSizeMultiplier={maxFontScale.label} style={styles.batchBadgeText}>{batch.count}</Text>
                </View>
              )}
            </View>
            <Text style={styles.sideLabel}>{t('common.done')}</Text>
          </Pressable>
        ) : (
          <Pressable
            style={styles.sideButton}
            onPress={onManual}
            disabled={processing}
            accessibilityLabel={t('logsheets.manual')}
          >
            <Icon name="edit" size={22} color="#FFFFFF" />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.sideLabel}>{t('logsheets.camera.manualShort')}</Text>
          </Pressable>
        )}
      </View>

      {previewLayer}
      {failureDialog}
    </View>
  );
}

const BOTTOM_BAR_H = 106;
const PREVIEW_BOTTOM = 156;
const HELPER_H = 84;
const CORNER = 26;
const CORNER_W = 3;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  previewLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000',
    zIndex: 5,
  },
  previewImageWrap: {
    flex: 1,
    marginHorizontal: spacing.md,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  previewImage: { width: '100%', height: '100%' },
  previewScanLine: { top: 0 },
  previewActions: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: 0,
    gap: spacing.sm + 4,
  },
  previewRow: { flexDirection: 'row', gap: spacing.sm + 4 },
  previewTools: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  previewTool: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  previewToolText: { ...textStyles.label, color: '#FFFFFF', flexShrink: 1 },
  hidden: { opacity: 0 },
  previewSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 52,
    borderRadius: radius.button,
    borderWidth: borderWidth.hairline,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  previewSecondaryText: { ...textStyles.button, color: '#FFFFFF', flexShrink: 1 },
  previewPrimary: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 52,
    borderRadius: radius.button,
    backgroundColor: darkColors.accent,
  },
  previewPrimaryText: {
    color: darkColors.onAccent,
    ...textStyles.button,
    flexShrink: 1,
  },
  previewBusy: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm + 2,
  },
  previewBusyTextWrap: { flexShrink: 1 },
  previewBusyText: { ...textStyles.bodyMedium, color: '#FFFFFF' },
  previewBusyHint: { ...textStyles.caption, color: 'rgba(255,255,255,0.65)', marginTop: 2 },
  disabled: { opacity: 0.4 },
  dim: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)' },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: '#FFFFFF' },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_W,
    borderLeftWidth: CORNER_W,
    borderTopLeftRadius: radius.lg,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_W,
    borderRightWidth: CORNER_W,
    borderTopRightRadius: radius.lg,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_W,
    borderLeftWidth: CORNER_W,
    borderBottomLeftRadius: radius.lg,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_W,
    borderRightWidth: CORNER_W,
    borderBottomRightRadius: radius.lg,
  },
  scanLine: {
    position: 'absolute',
    left: 8,
    right: 8,
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: darkColors.accent,
  },
  helperWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  helperText: {
    color: '#FFFFFF',
    ...textStyles.bodyMedium,
    textAlign: 'center',
  },
  tipChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: radius.full,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm + 4,
  },
  tipText: { ...textStyles.caption, color: '#FFFFFF' },
  topBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    marginHorizontal: spacing.sm,
    color: '#FFFFFF',
    ...textStyles.bodyStrong,
  },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  flashButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 44,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  flashButtonActive: { backgroundColor: darkColors.accent },
  flashText: { ...textStyles.label, color: '#FFFFFF' },
  flashTextActive: { color: darkColors.onAccent },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingTop: spacing.md,
  },
  sideButton: { width: 64, alignItems: 'center', gap: 4 },
  sideLabel: { ...textStyles.label, color: '#FFFFFF', opacity: 0.85 },
  batchThumbWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  batchThumb: { width: '100%', height: '100%', borderRadius: 6 },
  batchBadge: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: radius.full,
    backgroundColor: darkColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  batchBadgeText: { ...textStyles.label, color: darkColors.onAccent },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterPressed: { transform: [{ scale: 0.94 }] },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#FFFFFF' },
  permissionWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm + 2,
  },
  permissionIconWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: darkColors.bgSurfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: { ...textStyles.sheetTitle, color: darkColors.textPrimary, textAlign: 'center' },
  permissionBody: {
    color: darkColors.textSecondary,
    ...textStyles.caption,
    textAlign: 'center',
  },
  permissionButton: {
    backgroundColor: darkColors.accent,
    borderRadius: radius.button,
    paddingVertical: spacing.sm + 6,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.sm,
  },
  permissionButtonText: {
    color: darkColors.onAccent,
    ...textStyles.button,
  },
  permissionLink: { ...textStyles.button, color: darkColors.textSecondary, marginTop: spacing.xs },
  dialogOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogCard: {
    width: '84%',
    maxWidth: 400,
    backgroundColor: darkColors.bgElevated,
    borderRadius: radius.sheet,
    padding: spacing.lg,
  },
  dialogIconWrap: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: darkColors.bgSurfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm + 2,
  },
  dialogTitle: {
    color: darkColors.textPrimary,
    ...textStyles.sheetTitle,
    marginBottom: spacing.xs,
  },
  dialogBody: {
    color: darkColors.textSecondary,
    ...textStyles.caption,
    marginBottom: spacing.lg,
  },
  dialogPrimary: {
    backgroundColor: darkColors.accent,
    borderRadius: radius.button,
    paddingVertical: spacing.sm + 5,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  dialogPrimaryText: { ...textStyles.button, color: darkColors.onAccent },
  dialogSpaced: { marginBottom: spacing.sm },
  dialogSecondary: {
    borderWidth: borderWidth.hairline,
    borderColor: darkColors.border,
    borderRadius: radius.button,
    paddingVertical: spacing.sm + 5,
    alignItems: 'center',
  },
  dialogSecondaryText: { ...textStyles.button, color: '#FFFFFF' },
});
