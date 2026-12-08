import { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import {
  buildShareMessage,
  buildShareUrl,
  createShareLink,
  ensureSynced,
  isShareAvailable,
  revokeShareLink,
} from '../../lib/shareLink';
import { openWhatsApp } from '../../lib/whatsapp';
import { useAppFlowStore } from '../../store/useAppFlowStore';
import { useDialogStore } from '../../store/useDialogStore';
import { useProfileStore } from '../../store/useProfileStore';
import { useShareStore } from '../../store/useShareStore';
import { fontFamily, minTouchTarget, radius, spacing, ThemeColors, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';
import { relativeTime } from './ViewingBadge';

const guard = { busy: false };

interface LiveShareSheetProps {
  visible: boolean;
  personId: string;
  personName: string;
  phone?: string;
  onClose: () => void;
}

export function LiveShareSheet({ visible, personId, personName, phone, onClose }: LiveShareSheetProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const isSignedIn = useAppFlowStore((s) => s.isSignedIn);
  const ownerName = useProfileStore((s) => s.name);
  const share = useShareStore((s) => s.shares[personId]);
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'working'>('idle');
  const [syncWarn, setSyncWarn] = useState(false);

  function close() {
    setPhase('idle');
    setSyncWarn(false);
    onClose();
  }

  const available = isSignedIn && isShareAvailable();

  function fail(titleKey = 'people.live.errorTitle', bodyKey = 'people.live.errorBody') {
    useDialogStore.getState().show({
      title: t(titleKey),
      message: t(bodyKey),
      confirmText: t('common.gotIt'),
      onConfirm: () => undefined,
    });
  }

  async function obtainUrl(): Promise<string | null> {
    setPhase('waiting');
    const synced = await ensureSynced();
    setSyncWarn(!synced);
    setPhase('working');
    let token = share?.active ? share.token : null;
    if (!token) {
      const res = await createShareLink(personId);
      if (!res.ok) return null;
      token = res.data.token;
      void useShareStore.getState().refresh();
    }
    return buildShareUrl(token);
  }

  async function run(task: (url: string) => Promise<void>) {
    if (guard.busy) return;
    guard.busy = true;
    haptics.tap();
    try {
      const url = await obtainUrl();
      if (!url) {
        fail();
        return;
      }
      await task(url);
    } catch {
      fail();
    } finally {
      guard.busy = false;
      setPhase('idle');
    }
  }

  const sendWhatsApp = () =>
    run(async (url) => {
      await openWhatsApp(phone, buildShareMessage(ownerName, personName, url));
    });

  const shareLink = () =>
    run(async (url) => {
      await Share.share({ message: buildShareMessage(ownerName, personName, url) }).catch(() => undefined);
    });

  function stopSharing() {
    if (guard.busy) return;
    useDialogStore.getState().show({
      title: t('people.live.stopTitle'),
      message: t('people.live.stopConfirm', { name: personName }),
      confirmText: t('people.live.stop'),
      destructive: true,
      onConfirm: () => {
        void (async () => {
          if (guard.busy) return;
          guard.busy = true;
          setPhase('working');
          try {
            const res = await revokeShareLink(personId);
            if (!res.ok) fail('people.live.stopFailed');
            else {
              await useShareStore.getState().refresh();
              close();
            }
          } finally {
            guard.busy = false;
            setPhase('idle');
          }
        })();
      },
    });
  }

  const working = phase !== 'idle';
  const options: { key: string; icon: IconName; title: string; body: string; onPress: () => void; destructive?: boolean }[] = [
    { key: 'whatsapp', icon: 'phone', title: t('people.live.send'), body: t('people.live.sendBody', { name: personName }), onPress: sendWhatsApp },
    { key: 'share', icon: 'link', title: t('people.live.copy'), body: t('people.live.copyBody'), onPress: shareLink },
  ];
  if (share?.active) {
    options.push({ key: 'stop', icon: 'trash', title: t('people.live.stop'), body: t('people.live.stopBody'), onPress: stopSharing, destructive: true });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel={t('people.live.close')} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.handle} />
        <Text style={styles.title} accessibilityRole="header">
          {t('people.live.title')}
        </Text>
        <ScrollView contentContainerStyle={styles.body} bounces={false}>
          {!available ? (
            <View style={styles.notice} accessibilityRole="alert">
              <Text style={styles.noticeTitle}>{t('people.live.signIn')}</Text>
              <Text style={styles.subtitle}>{t('people.live.signInBody')}</Text>
            </View>
          ) : (
            <>
              <Text style={styles.subtitle}>{t('people.live.subtitle', { name: personName })}</Text>
              {share?.active && (
                <View style={styles.activeBox} accessible>
                  <Text style={styles.activeText}>
                    {share.lastViewedAt
                      ? t('people.live.active', { when: relativeTime(t, share.lastViewedAt) })
                      : t('people.live.activeNever')}
                  </Text>
                  <Text style={styles.meta}>{t('people.live.views', { count: share.viewCount })}</Text>
                </View>
              )}
              {phase === 'waiting' && (
                <View style={styles.hintRow} accessibilityLiveRegion="polite">
                  <ActivityIndicator size="small" color={colors.brand} />
                  <Text style={styles.hint}>{t('people.live.waiting')}</Text>
                </View>
              )}
              {syncWarn && phase !== 'waiting' && <Text style={styles.warn}>{t('people.live.syncWarn')}</Text>}
              {options.map((o) => (
                <Pressable
                  key={o.key}
                  disabled={working}
                  style={({ pressed }) => [styles.option, (pressed || working) && styles.pressed]}
                  onPress={o.onPress}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: working }}
                  accessibilityLabel={o.title}
                >
                  <View style={styles.optionIcon}>
                    <Icon name={o.icon} size={20} color={o.destructive ? colors.moneyOut : colors.textPrimary} />
                  </View>
                  <View style={styles.optionBody}>
                    <Text style={[styles.optionTitle, o.destructive && { color: colors.moneyOut }]}>{o.title}</Text>
                    <Text style={styles.optionText}>{o.body}</Text>
                  </View>
                </Pressable>
              ))}
            </>
          )}
        </ScrollView>
        <Pressable style={styles.close} onPress={close} accessibilityRole="button" accessibilityLabel={t('people.live.close')}>
          <Text style={styles.closeText}>{t('people.live.close')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
    sheet: {
      backgroundColor: colors.bgElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      gap: spacing.sm,
      maxHeight: '85%',
    },
    handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.sm },
    title: { color: colors.textPrimary, fontSize: 18, fontFamily: fontFamily.bodySemiBold },
    body: { gap: spacing.sm },
    subtitle: { color: colors.textSecondary, fontSize: 14, lineHeight: 19 },
    notice: { backgroundColor: colors.bgSurface, borderRadius: radius.card, padding: spacing.md, gap: spacing.xs },
    noticeTitle: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    activeBox: { backgroundColor: colors.moneyInSoft, borderRadius: radius.card, padding: spacing.sm + 4, gap: 2 },
    activeText: { color: colors.moneyIn, fontSize: 14, fontFamily: fontFamily.bodySemiBold, flexShrink: 1 },
    meta: { color: colors.textSecondary, fontSize: 12 },
    hintRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    hint: { color: colors.textSecondary, fontSize: 13, flexShrink: 1 },
    warn: { color: colors.warning, fontSize: 13, lineHeight: 18 },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      padding: spacing.sm + 6,
      minHeight: minTouchTarget,
    },
    pressed: { opacity: 0.6 },
    optionIcon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
    optionBody: { flex: 1, minWidth: 0, gap: 2 },
    optionTitle: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    optionText: { color: colors.textSecondary, fontSize: 13 },
    close: { minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
    closeText: { color: colors.textSecondary, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
  });
