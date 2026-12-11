import { Pressable, StyleSheet, Text, View } from 'react-native';
import { translate, useLanguage, useT } from '../i18n';
import type { Language } from '../i18n';
import { shortMonth } from '../lib/dateGroup';
import { haptics } from '../lib/haptics';
import { isLocalAuth } from '../lib/supabase';
import { syncNow } from '../lib/sync/syncEngine';
import { EnterView } from './motion/EnterView';
import { useSystemReduceMotion } from './motion/useSystemReduceMotion';
import { useAppFlowStore } from '../store/useAppFlowStore';
import { SyncStatus, useSyncStore } from '../store/useSyncStore';
import {
  borderWidth,
  fontFamily,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../theme';

export type SyncPillKind =
  'local' | 'connecting' | 'syncing' | 'synced' | 'offline' | 'offlinePending' | 'error';

export function getSyncPillKind(
  signedIn: boolean,
  localAuth: boolean,
  status: SyncStatus,
  pendingChanges: boolean,
): SyncPillKind {
  if (!signedIn || localAuth) return 'local';
  switch (status) {
    case 'syncing':
      return 'syncing';
    case 'synced':
      return 'synced';
    case 'offline':
      return pendingChanges ? 'offlinePending' : 'offline';
    case 'error':
      return 'error';
    default:
      return 'connecting';
  }
}

export function useSyncKind(): { kind: SyncPillKind; canSync: boolean } {
  const isSignedIn = useAppFlowStore((s) => s.isSignedIn);
  const status = useSyncStore((s) => s.status);
  const pendingChanges = useSyncStore((s) => s.pendingChanges);
  const kind = getSyncPillKind(isSignedIn, isLocalAuth, status, pendingChanges);
  return { kind, canSync: kind !== 'local' && kind !== 'syncing' };
}

export function formatLastSynced(at: number, now: number, language: Language): string {
  const diff = Math.max(0, now - at);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return translate(language, 'sync.card.justNow');
  if (minutes < 60) return translate(language, 'sync.card.minutesAgo', { count: minutes });
  const date = new Date(at);
  if (minutes < 60 * 6)
    return translate(language, 'sync.card.hoursAgo', { count: Math.floor(minutes / 60) });
  const sameDay = new Date(now).toDateString() === date.toDateString();
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `${translate(language, 'dates.today')}, ${time}`;
  const dateText = `${date.getDate()} ${shortMonth(date.getMonth() + 1, language)} ${date.getFullYear()}`;
  return translate(language, 'sync.card.at', { date: dateText, time });
}

export function dotColorFor(kind: SyncPillKind, colors: ThemeColors): string {
  switch (kind) {
    case 'synced':
      return colors.moneyIn;
    case 'syncing':
    case 'connecting':
      return colors.textTertiary;
    case 'error':
      return colors.moneyOut;
    case 'offline':
    case 'offlinePending':
      return colors.textTertiary;
    default:
      return colors.textTertiary;
  }
}

export const SYNC_DOT_KINDS: readonly SyncPillKind[] = ['offline', 'offlinePending', 'error'];

export function isSyncDotVisible(kind: SyncPillKind): boolean {
  return SYNC_DOT_KINDS.includes(kind);
}

export function SyncDot() {
  const t = useT();
  useLanguage();
  const colors = useTheme();
  const { kind, canSync } = useSyncKind();
  const reduceMotion = useSystemReduceMotion();
  if (!isSyncDotVisible(kind)) return null;
  const label = t(`sync.pill.${kind}`);
  const color = dotColorFor(kind, colors);

  function handlePress() {
    if (!canSync) return;
    haptics.tap();
    syncNow().catch(() => {});
  }

  return (
    <Pressable
      onPress={handlePress}
      disabled={!canSync}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.bgSurface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
      accessibilityRole={canSync ? 'button' : 'text'}
      accessibilityLabel={canSync ? `${label}. ${t('sync.pill.a11yTap')}` : label}
      accessibilityState={{ disabled: !canSync }}
    >
      <EnterView
        key={kind}
        style={styles.content}
        enabled={!reduceMotion}
        duration={180}
        fromScale={0.9}
      >
        <View style={[styles.dot, { backgroundColor: color }]} testID="sync-pill-dot" />
        <Text
          style={[styles.text, { color: kind === 'error' ? colors.moneyOut : colors.textPrimary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.meta}
        >
          {label}
        </Text>
      </EnterView>
    </Pressable>
  );
}

export const SyncStatusPill = SyncDot;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    paddingHorizontal: spacing.stackGap - 2,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hairline,
    flexShrink: 1,
    maxWidth: '60%',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm - 2, flexShrink: 1 },
  pressed: { opacity: 0.6 },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  text: { ...textStyles.meta, fontFamily: fontFamily.semiBold, flexShrink: 1 },
});
