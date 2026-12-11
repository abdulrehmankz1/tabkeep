import { useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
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
import { spacing, useTheme } from '../../theme';
import { EnterView } from '../motion/EnterView';
import { motionDuration } from '../motion/tokens';
import { OptionRow, SheetOption } from '../OptionSheet';
import { ActionButton } from '../ui/ActionButton';
import { AppText } from '../ui/AppText';
import { BottomSheet } from '../ui/BottomSheet';
import { Card } from '../ui/Card';
import { relativeTime } from './ViewingBadge';

const guard = { busy: false };

interface LiveShareSheetProps {
  visible: boolean;
  personId: string;
  personName: string;
  phone?: string;
  onClose: () => void;
}

export function LiveShareSheet({
  visible,
  personId,
  personName,
  phone,
  onClose,
}: LiveShareSheetProps) {
  const t = useT();
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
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
      await Share.share({ message: buildShareMessage(ownerName, personName, url) }).catch(
        () => undefined,
      );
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
  const options: SheetOption[] = [
    {
      key: 'whatsapp',
      icon: 'whatsapp',
      title: t('people.live.send'),
      body: t('people.live.sendBody', { name: personName }),
      onPress: sendWhatsApp,
      disabled: working,
    },
    {
      key: 'share',
      icon: 'link',
      title: t('people.live.copy'),
      body: t('people.live.copyBody'),
      onPress: shareLink,
      disabled: working,
    },
  ];
  if (share?.active) {
    options.push({
      key: 'stop',
      icon: 'trash',
      title: t('people.live.stop'),
      body: t('people.live.stopBody'),
      onPress: stopSharing,
      danger: true,
      disabled: working,
    });
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={t('people.live.title')}
      subtitle={available ? t('people.live.subtitle', { name: personName }) : undefined}
    >
      {!available ? (
        <Card padded style={styles.block}>
          <View accessibilityRole="alert" style={styles.notice}>
            <AppText variant="bodyStrong">{t('people.live.signIn')}</AppText>
            <AppText variant="caption" tone="secondary">
              {t('people.live.signInBody')}
            </AppText>
          </View>
        </Card>
      ) : (
        <>
          {share?.active && (
            <View style={styles.active} accessible>
              <View style={[styles.dot, { backgroundColor: colors.moneyIn }]} />
              <View style={styles.activeText}>
                <AppText variant="bodyStrong">
                  {share.lastViewedAt
                    ? t('people.live.active', { when: relativeTime(t, share.lastViewedAt) })
                    : t('people.live.activeNever')}
                </AppText>
                <AppText variant="meta" tone="secondary">
                  {t('people.live.views', { count: share.viewCount })}
                </AppText>
              </View>
            </View>
          )}
          {phase === 'waiting' && (
            <EnterView
              style={styles.hintRow}
              accessibilityLiveRegion="polite"
              enabled={!reduceMotion}
              duration={motionDuration.fast}
            >
              <ActivityIndicator size="small" color={colors.textPrimary} />
              <AppText variant="caption" tone="secondary" style={styles.shrink}>
                {t('people.live.waiting')}
              </AppText>
            </EnterView>
          )}
          {syncWarn && phase !== 'waiting' && (
            <AppText variant="caption" color={colors.warning}>
              {t('people.live.syncWarn')}
            </AppText>
          )}
          <Card style={styles.block}>
            {options.map((o) => (
              <OptionRow key={o.key} option={o} />
            ))}
          </Card>
        </>
      )}
      <ActionButton variant="ghost" label={t('people.live.close')} onPress={close} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: spacing.xs },
  notice: { gap: spacing.xs },
  active: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingVertical: spacing.xs,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  activeText: { flex: 1, minWidth: 0, gap: 2 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
});
