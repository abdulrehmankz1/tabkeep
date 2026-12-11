import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { haptics } from '../../lib/haptics';
import { borderWidth, controlHeight, radius, spacing, useTheme } from '../../theme';
import { RevealView } from '../motion/RevealView';
import { MAX_STAGGER_ITEMS, motionEasing } from '../motion/tokens';
import { useRevealPercent } from '../motion/useRevealCount';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';
import { useCardSurface, useChartTone } from './surface';

export interface CategorySplitItem {
  key: string;
  label: string;
  amountText: string;
  percentText: string;
  value: number;
  color?: string;
  accessibilityLabel?: string;
  onPress?: () => void;
}

export interface CategorySplitProps {
  items: readonly CategorySplitItem[];
  footerLeft?: string;
  footerRight?: string;
  header?: ReactNode;
  style?: StyleProp<ViewStyle>;
  revealRows?: boolean;
}

const LEADER = '· '.repeat(80);
const SWATCH = 12;
const BAR_HEIGHT = 14;
const SEGMENT_GAP = 3;
const SEGMENT_MIN = 6;
const WIPE_DURATION = 400;

function RevealBar({ style, children }: { style: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const measured = width > 0;
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) progress.value = 1;
    else if (measured) progress.value = withTiming(1, { duration: WIPE_DURATION, easing: motionEasing });
  }, [measured, progress, reduceMotion]);

  const clip = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <View
      style={[styles.barWrap, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.clip, clip]}>
        <View style={[styles.bar, measured ? { width } : null]}>{children}</View>
      </Animated.View>
    </View>
  );
}

function Percent({ text, count }: { text: string; count: boolean }) {
  const shown = useRevealPercent(text, undefined, count);
  return (
    <AppText variant="numericSmall" tone="secondary" style={styles.percent}>
      {shown}
    </AppText>
  );
}

export function CategorySplit({ items, footerLeft, footerRight, header, style, revealRows = true }: CategorySplitProps) {
  const colors = useTheme();
  const surface = useCardSurface();
  const tone = useChartTone();
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const total = sorted.reduce((a, it) => a + Math.max(0, it.value), 0);

  return (
    <Card divided={false} style={[styles.card, surface, style]}>
      {header}
      {sorted.length > 0 ? (
        <RevealBar style={header ? styles.barAfterHeader : null}>
          {sorted.map((it, i) => (
            <View
              key={it.key}
              style={[
                styles.segment,
                { flexGrow: total > 0 ? Math.max(0.01, it.value / total) : 1, backgroundColor: tone(i) },
              ]}
            />
          ))}
        </RevealBar>
      ) : null}
      {footerLeft || footerRight ? (
        <View style={styles.footer}>
          <AppText variant="meta" tone="tertiary" style={styles.footerText}>
            {footerLeft ?? ''}
          </AppText>
          <AppText variant="meta" tone="tertiary" align="right" style={styles.footerText}>
            {footerRight ?? ''}
          </AppText>
        </View>
      ) : null}
      {sorted.length > 0 ? (
        <View style={[styles.list, { borderTopColor: colors.borderSoft }]}>
          {sorted.map((it, i) => (
            <RevealView key={it.key} index={i} enabled={revealRows}>
              <Pressable
                onPress={
                  it.onPress
                    ? () => {
                        haptics.tap();
                        it.onPress?.();
                      }
                    : undefined
                }
                disabled={!it.onPress}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                accessibilityRole={it.onPress ? 'button' : 'text'}
                accessibilityLabel={it.accessibilityLabel ?? `${it.label}, ${it.amountText}, ${it.percentText}`}
              >
                <View style={[styles.swatch, { backgroundColor: tone(i) }]} />
                <AppText variant="bodyMedium" style={styles.label}>
                  {it.label}
                </AppText>
                <AppText
                  variant="meta"
                  tone="tertiary"
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  style={styles.leader}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                >
                  {LEADER}
                </AppText>
                <Percent text={it.percentText} count={i < MAX_STAGGER_ITEMS} />
                <AppText variant="numeric" style={styles.amount}>
                  {it.amountText}
                </AppText>
              </Pressable>
            </RevealView>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md },
  barWrap: { height: BAR_HEIGHT },
  clip: { height: '100%', overflow: 'hidden' },
  bar: { flexDirection: 'row', height: '100%', gap: SEGMENT_GAP },
  barAfterHeader: { marginTop: spacing.md },
  segment: { flexBasis: 0, minWidth: SEGMENT_MIN, borderRadius: radius.pill },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.sm, gap: spacing.stackGap },
  footerText: { flexShrink: 1 },
  list: { marginTop: spacing.stackGap, paddingTop: spacing.xs, borderTopWidth: borderWidth.hairline },
  row: {
    minHeight: controlHeight.dialogButton,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: radius.pill },
  label: { flexShrink: 1 },
  leader: { flex: 1, minWidth: 12, overflow: 'hidden' },
  percent: { minWidth: 36, textAlign: 'right' },
  amount: { minWidth: 72, textAlign: 'right' },
  pressed: { opacity: 0.6 },
});
