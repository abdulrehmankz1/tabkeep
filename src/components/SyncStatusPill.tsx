import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { translate, useLanguage, useT } from '../i18n';
import type { Language } from '../i18n';
import { shortMonth } from '../lib/dateGroup';
import { haptics } from '../lib/haptics';
import { isLocalAuth } from '../lib/supabase';
import { syncNow } from '../lib/sync/syncEngine';
import { useAppFlowStore } from '../store/useAppFlowStore';
import { SyncStatus, useSyncStore } from '../store/useSyncStore';
import { borderWidth, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';

export type SyncPillKind = 'local' | 'connecting' | 'syncing' | 'synced' | 'offline' | 'offlinePending' | 'error';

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
  if (minutes < 60 * 6) return translate(language, 'sync.card.hoursAgo', { count: Math.floor(minutes / 60) });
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
      return colors.foil;
    case 'error':
      return colors.moneyOut;
    case 'offline':
    case 'offlinePending':
      return colors.textTertiary;
    default:
      return colors.foil;
  }
}

function PulsingDot({ color, pulsing }: { color: string; pulsing: boolean }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (pulsing) {
      opacity.value = withRepeat(withTiming(0.25, { duration: 700, easing: Easing.inOut(Easing.ease) }), -1, true);
    } else {
      cancelAnimation(opacity);
      opacity.value = 1;
    }
    return () => cancelAnimation(opacity);
  }, [pulsing, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[dotStyle, { backgroundColor: color }, animated]} testID="sync-pill-dot" />;
}

const dotStyle = { width: 8, height: 8, borderRadius: radius.full };

export function SyncStatusPill() {
  const t = useT();
  useLanguage();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { kind, canSync } = useSyncKind();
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
      hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      accessibilityRole={canSync ? 'button' : 'text'}
      accessibilityLabel={canSync ? `${label}. ${t('sync.pill.a11yTap')}` : label}
      accessibilityState={{ disabled: !canSync, busy: kind === 'syncing' }}
    >
      <PulsingDot color={color} pulsing={kind === 'syncing' || kind === 'connecting'} />
      <Text style={[styles.text, kind === 'error' && { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 28,
      flexShrink: 1,
      maxWidth: '60%',
      paddingHorizontal: spacing.sm + spacing.xs,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.full,
    },
    pressed: {
      backgroundColor: colors.raised,
    },
    text: {
      ...textStyles.caption,
      fontFamily: textStyles.listItem.fontFamily,
      fontSize: 12,
      color: colors.textSecondary,
      flexShrink: 1,
    },
  });
