import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useT } from '../../i18n';
import type { ShareInfo } from '../../lib/shareLink';
import { maxFontScale, spacing, textStyles, ThemeColors, useTheme } from '../../theme';

type Translate = (key: string, params?: Record<string, string | number>) => string;

export function relativeTime(t: Translate, at: number, now: number = Date.now()): string {
  const min = Math.floor(Math.max(0, now - at) / 60_000);
  if (min < 1) return t('people.live.ago.now');
  if (min < 60) return t('people.live.ago.min', { count: min });
  const hours = Math.floor(min / 60);
  if (hours < 24) return t('people.live.ago.hour', { count: hours });
  return t('people.live.ago.day', { count: Math.floor(hours / 24) });
}

export type BadgeKind = 'viewing' | 'seen' | 'none';

export function badgeKind(share: ShareInfo | undefined): BadgeKind {
  if (!share || !share.active) return 'none';
  if (share.viewing) return 'viewing';
  return share.lastViewedAt ? 'seen' : 'none';
}

function PulseDot({ color }: { color: string }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(withRepeat(withTiming(0.35, { duration: 800 }), -1, true));
    return () => cancelAnimation(o);
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

interface ViewingBadgeProps {
  share: ShareInfo | undefined;
  name: string;
  compact?: boolean;
}

export function ViewingBadge({ share, name, compact }: ViewingBadgeProps) {
  const t = useT();
  const colors = useTheme();
  const textStyle = useMemo(() => createText(colors), [colors]);
  const kind = badgeKind(share);
  if (kind === 'none' || !share) return null;

  if (kind === 'viewing') {
    const label = t('people.live.viewingNow', { name });
    return (
      <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={label}>
        <PulseDot color={colors.moneyIn} />
        <Text
          style={[textStyle.viewing, compact && textStyle.compact]}
          numberOfLines={compact ? 1 : 2}
          maxFontSizeMultiplier={compact ? maxFontScale.meta : maxFontScale.label}
        >
          {label}
        </Text>
      </View>
    );
  }

  const label = t('people.live.seen', { when: relativeTime(t, share.lastViewedAt as number) });
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={label}>
      <Text style={[textStyle.seen, compact && textStyle.compact]} numberOfLines={1} maxFontSizeMultiplier={maxFontScale.meta}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});

const createText = (colors: ThemeColors) =>
  StyleSheet.create({
    viewing: { ...textStyles.label, color: colors.textPrimary, flexShrink: 1 },
    seen: { ...textStyles.meta, color: colors.textTertiary, flexShrink: 1 },
    compact: { ...textStyles.meta },
  });
