import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../lib/haptics';
import { safePush } from '../lib/navGuard';
import { canChangeCombine } from '../lib/batchQueue';
import { pickBatchFromGallery, useBatchScanStore } from '../store/useBatchScanStore';
import { useDialogStore } from '../store/useDialogStore';
import { borderWidth, controlHeight, maxFontScale, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';
import { Icon, IconName } from './icons';
import { useT } from '../i18n';

interface BatchSourceSheetProps {
  visible: boolean;
  onClose: () => void;
  onGallery: () => void;
  onCamera: () => void;
}

export function BatchSourceSheet({ visible, onClose, onGallery, onCamera }: BatchSourceSheetProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const combine = useBatchScanStore((s) => s.combine);

  const option = (icon: IconName, title: string, body: string, onPress: () => void) => (
    <Pressable style={({ pressed }) => [styles.option, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button">
      <View style={styles.optionIcon}>
        <Icon name={icon} size={20} color={colors.textPrimary} />
      </View>
      <View style={styles.optionBody}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionText}>{body}</Text>
      </View>
      <Icon name="chevronright" size={18} color={colors.textSecondary} />
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.handle} />
        <Text maxFontSizeMultiplier={maxFontScale.sheetTitle} style={styles.title} accessibilityRole="header">{t('logsheets.scanMany')}</Text>
        <Text style={styles.subtitle}>
          {t('logsheets.source.subtitle', { mode: combine ? t('logsheets.source.modeCombine') : t('logsheets.source.modeSeparate') })}
        </Text>
        <CombineToggle />
        {option('image', t('logsheets.source.gallery'), t('logsheets.source.galleryDesc'), onGallery)}
        {option('camera', t('logsheets.source.camera'), t('logsheets.source.cameraDesc'), onCamera)}
      </View>
    </Modal>
  );
}

/** "Combine all pages into one sheet"; only shown while the batch has nothing saved yet. */
export function CombineToggle() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const combine = useBatchScanStore((s) => s.combine);
  const changeable = useBatchScanStore(canChangeCombine);
  const setCombine = useBatchScanStore((s) => s.setCombine);
  if (!changeable) return null;
  const toggle = (value: boolean) => {
    haptics.select();
    setCombine(value);
  };
  return (
    <Pressable style={styles.toggle} onPress={() => toggle(!combine)} accessibilityRole="switch" accessibilityState={{ checked: combine }}>
      <View style={styles.optionBody}>
        <Text style={styles.optionTitle}>{t('logsheets.source.combine')}</Text>
        <Text style={styles.optionText}>{combine ? t('logsheets.source.combineOn') : t('logsheets.source.combineOff')}</Text>
      </View>
      <Switch
        value={combine}
        onValueChange={toggle}
        trackColor={{ true: colors.brand, false: colors.border }}
        thumbColor={colors.bgSurface}
        accessibilityLabel={t('logsheets.source.combine')}
      />
    </Pressable>
  );
}

const MODAL_CLOSE_MS = 350;

// Source picker for batch scans; `openQueue` navigates to the batch screen after a gallery pick.
export function useBatchSource(openQueue: boolean) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  const showDialog = useDialogStore((s) => s.show);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function afterClose(fn: () => void) {
    setVisible(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      fn();
    }, MODAL_CLOSE_MS);
  }

  function close() {
    setVisible(false);
  }

  function handleGallery() {
    haptics.tap();
    afterClose(async () => {
      const { result, count } = await pickBatchFromGallery();
      if (result === 'added') {
        haptics.success();
        if (openQueue) safePush('/log-sheet-batch');
      } else if (result === 'error' && count === 0) {
        showDialog({ title: t('logsheets.source.addFailedTitle'), message: t('logsheets.source.addFailedMsg'), confirmText: t('common.ok'), onConfirm: () => {} });
      }
    });
  }

  function handleCamera() {
    haptics.tap();
    afterClose(() => safePush('/scan-log-sheet-batch'));
  }

  return {
    open: () => {
      haptics.tap();
      setVisible(true);
    },
    sheet: <BatchSourceSheet visible={visible} onClose={close} onGallery={handleGallery} onCamera={handleCamera} />,
  };
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.overlay },
    sheet: {
      backgroundColor: colors.bgPrimary,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      paddingHorizontal: spacing.screen,
      paddingTop: spacing.sm,
      gap: spacing.sm,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.border,
      marginBottom: spacing.sm,
    },
    title: { ...textStyles.sheetTitle, color: colors.textPrimary },
    subtitle: { ...textStyles.caption, color: colors.textSecondary, marginBottom: spacing.sm },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.stackGap,
      minHeight: 72,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.stackGap,
    },
    pressed: { opacity: 0.7 },
    toggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.stackGap,
      minHeight: controlHeight.rowWithMeta,
      borderRadius: radius.input,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
    },
    optionIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.bgSurfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionBody: { flex: 1, gap: 2 },
    optionTitle: { ...textStyles.bodyStrong, color: colors.textPrimary },
    optionText: { ...textStyles.caption, color: colors.textSecondary },
  });
