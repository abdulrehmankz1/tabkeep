import { useEffect, useRef, useState } from 'react';
import { Animated, I18nManager, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { haptics } from '../../lib/haptics';
import { maxFontScale, radius, spacing, textStyles, useTheme } from '../../theme';
import { animateTo, settleTo } from '../motion/nativeMotion';
import { PressableScale } from '../motion/PressableScale';
import { motionDuration } from '../motion/tokens';
import { useSelectionProgress } from '../motion/useSelectionProgress';

export interface SegmentOption<K extends string = string> {
  key: K;
  label: string;
  count?: number;
}

export interface SegmentedUnderlineProps<K extends string = string> {
  options: SegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}

export function segmentLabel(option: SegmentOption): string {
  return option.count === undefined ? option.label : `${option.label} ${option.count}`;
}

const BAR_PADDING = spacing.xs;
const TAB_GAP = 2;

export function segmentWidth(barWidth: number, count: number): number {
  if (barWidth <= 0 || count <= 0) return 0;
  return Math.max(0, (barWidth - BAR_PADDING * 2 - TAB_GAP * (count - 1)) / count);
}

export function segmentOffset(index: number, width: number): number {
  return Math.max(0, index) * (width + TAB_GAP);
}

function SegmentText({ text, active }: { text: string; active: boolean }) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSelectionProgress(active, motionDuration.base);
  const { textSecondary, bgPrimary } = colors;
  const ink = {
    color: progress.interpolate({ inputRange: [0, 1], outputRange: [textSecondary, bgPrimary] }),
  };
  return (
    <Animated.Text
      style={[styles.label, { color: active ? bgPrimary : textSecondary }, !reduceMotion && ink]}
      maxFontSizeMultiplier={maxFontScale.bodyStrong}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
    >
      {text}
    </Animated.Text>
  );
}

export function SegmentedUnderline<K extends string>({
  options,
  value,
  onChange,
  style,
}: SegmentedUnderlineProps<K>) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const width = segmentWidth(barWidth, options.length);
  const activeIndex = options.findIndex((option) => option.key === value);
  const sliding = width > 0 && activeIndex >= 0;
  const target = segmentOffset(activeIndex, width) * (I18nManager.isRTL ? -1 : 1);
  const [offset] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  useEffect(() => {
    if (!sliding) return;
    const animate = placed.current && !reduceMotion;
    placed.current = true;
    if (!animate) {
      settleTo(offset, target);
      return;
    }
    return animateTo(offset, target, { duration: motionDuration.base });
  }, [sliding, target, reduceMotion, offset]);
  const pill = { transform: [{ translateX: offset }] };

  return (
    <View
      style={[styles.bar, { backgroundColor: colors.bgSurfaceAlt }, style]}
      accessibilityRole="tablist"
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
    >
      {sliding && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, { width, backgroundColor: colors.textPrimary }, pill]}
        />
      )}
      {options.map((option) => {
        const active = option.key === value;
        const text = segmentLabel(option);
        return (
          <PressableScale
            key={option.key}
            dimTo={active ? 1 : 0.6}
            onPress={() => {
              if (active) return;
              haptics.select();
              onChange(option.key);
            }}
            style={[styles.tab, active && !sliding && { backgroundColor: colors.textPrimary }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={text}
          >
            <SegmentText text={text} active={active} />
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    padding: BAR_PADDING,
    gap: TAB_GAP,
    borderRadius: spacing.lg + 2,
  },
  pill: {
    position: 'absolute',
    top: BAR_PADDING,
    bottom: BAR_PADDING,
    left: BAR_PADDING,
    borderRadius: radius.pill,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  label: { ...textStyles.bodyStrong, textAlign: 'center' },
});
