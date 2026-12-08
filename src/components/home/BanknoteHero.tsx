import { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { borderWidth, fontSize, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { MoneyText } from './MoneyText';
import type { HomeCategory } from './types';

const GUIL_W = 300;
const GUIL_H = 150;
const GUILLOCHE_PATHS = Array.from({ length: 10 }, (_, k) => {
  let d = '';
  for (let x = 0; x <= GUIL_W; x += 6) {
    const y = GUIL_H / 2 + Math.sin(x / 34 + k * 0.63) * (GUIL_H * 0.36) * Math.cos(x / 90 + k * 0.3);
    d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
  }
  return d;
});

const STRIP_HEIGHT = 30;
const STRIP_LIFT = 1.14;
const STRIP_PAD = Math.ceil((STRIP_HEIGHT * (STRIP_LIFT - 1)) / 2);
const SEGMENT_MIN = 7;
const ease = Easing.bezier(...motion.easing);

interface BanknoteHeroProps {
  categories: HomeCategory[];
  monthTotal: number;
  monthLabel: string;
  serial: string;
  entryCount: number;
  dayOfMonth: number;
  daysInMonth: number;
  selected: HomeCategory | null;
  onSelect: (name: string) => void;
}

export function BanknoteHero({
  categories,
  monthTotal,
  monthLabel,
  serial,
  entryCount,
  dayOfMonth,
  daysInMonth,
  selected,
  onSelect,
}: BanknoteHeroProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [noteSize, setNoteSize] = useState({ w: 0, h: 0 });

  const focusPct = selected && monthTotal > 0 ? selected.pct : null;

  return (
    <View style={styles.note}>
      <View
        style={styles.clip}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setNoteSize((prev) => (Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
        }}
      >
        <Svg style={StyleSheet.absoluteFill} width={noteSize.w} height={noteSize.h}>
          <Defs>
            <LinearGradient id="homeNoteFill" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.surface} />
              <Stop offset="1" stopColor={colors.foilSoft} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={noteSize.w} height={noteSize.h} fill="url(#homeNoteFill)" />
        </Svg>
        <Svg
          style={styles.guilloche}
          viewBox={`0 0 ${GUIL_W} ${GUIL_H}`}
          preserveAspectRatio="none"
          fill="none"
          stroke={colors.foil}
          strokeWidth={0.8}
        >
          {GUILLOCHE_PATHS.map((d, i) => (
            <Path key={i} d={d} />
          ))}
        </Svg>
        <View style={styles.innerRule} pointerEvents="none" />

        <View style={styles.top}>
          <Text style={styles.label} numberOfLines={1}>
            {selected ? selected.label : t('home.spentIn', { month: monthLabel })}
          </Text>
          <Text style={styles.serial}>{serial}</Text>
        </View>

        <MoneyText
          paisas={selected ? selected.total : monthTotal}
          style={styles.amount}
          prefixSize={fontSize.body + 1}
        />

        <SecurityStrip
          categories={categories}
          monthTotal={monthTotal}
          selectedName={selected?.name ?? null}
          onSelect={onSelect}
        />

        <View style={styles.foot}>
          <Text style={styles.footText}>
            {focusPct !== null
              ? t('home.shareOf', { pct: focusPct, month: monthLabel })
              : entryCount === 1
                ? t('home.entriesOne')
                : t('home.entries', { count: entryCount })}
          </Text>
          <Text style={styles.footText}>{t('home.dayOf', { day: dayOfMonth, days: daysInMonth })}</Text>
        </View>
      </View>
    </View>
  );
}

interface SecurityStripProps {
  categories: HomeCategory[];
  monthTotal: number;
  selectedName: string | null;
  onSelect: (name: string) => void;
}

function SecurityStrip({ categories, monthTotal, selectedName, onSelect }: SecurityStripProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (width === 0) return;
    if (reduceMotion) {
      progress.set(1);
      return;
    }
    progress.set(withDelay(150, withTiming(1, { duration: 900, easing: ease })));
  }, [width, reduceMotion, progress]);

  const clipStyle = useAnimatedStyle(() => ({ width: progress.get() * width }));

  function onLayout(e: LayoutChangeEvent) {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  }

  return (
    <View style={styles.stripWrap} onLayout={onLayout}>
      <Animated.View style={[styles.stripClip, clipStyle]}>
        <View style={[styles.strip, { width }]}>
          {monthTotal === 0 ? (
            <View style={styles.stripEmpty} />
          ) : (
            categories.map((c, i) => (
              <Segment
                key={c.name}
                category={c}
                monthTotal={monthTotal}
                first={i === 0}
                last={i === categories.length - 1}
                selected={selectedName === c.name}
                dimmed={selectedName !== null && selectedName !== c.name}
                onPress={() => onSelect(c.name)}
              />
            ))
          )}
        </View>
      </Animated.View>
    </View>
  );
}

interface SegmentProps {
  category: HomeCategory;
  monthTotal: number;
  first: boolean;
  last: boolean;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
}

function Segment({ category, monthTotal, first, last, selected, dimmed, onPress }: SegmentProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const anim = useAnimatedStyle(() => {
    const duration = reduceMotion ? 0 : 200;
    return {
      opacity: withTiming(dimmed ? 0.25 : 1, { duration }),
      transform: [{ scaleY: withTiming(selected ? STRIP_LIFT : 1, { duration }) }],
    };
  }, [dimmed, selected, reduceMotion]);

  const pct = category.pct;

  return (
    <Animated.View
      style={[
        {
          flexGrow: category.total,
          flexShrink: 0,
          flexBasis: 0,
          minWidth: SEGMENT_MIN,
          backgroundColor: category.color,
          borderTopLeftRadius: first ? radius.stamp : radius.xs,
          borderBottomLeftRadius: first ? radius.stamp : radius.xs,
          borderTopRightRadius: last ? radius.stamp : radius.xs,
          borderBottomRightRadius: last ? radius.stamp : radius.xs,
        },
        anim,
      ]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onPress}
        hitSlop={{ top: STRIP_PAD + 6, bottom: STRIP_PAD + 6 }}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={t('home.segmentLabel', {
          category: category.label,
          amount: formatAmount(category.total),
          pct,
        })}
        accessibilityHint={t('home.focusHint')}
      />
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    note: {
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
      boxShadow: [{ offsetX: 0, offsetY: 10, blurRadius: 28, spreadDistance: -14, color: colors.shadow }],
    },
    clip: {
      borderRadius: radius.lg - borderWidth.hairline,
      overflow: 'hidden',
      paddingTop: spacing.md + spacing.xs,
      paddingHorizontal: spacing.md + spacing.xs,
      paddingBottom: spacing.md,
    },
    guilloche: {
      position: 'absolute',
      right: -20,
      top: 0,
      width: '75%',
      height: '100%',
      opacity: 0.2,
    },
    innerRule: {
      position: 'absolute',
      top: 5,
      left: 5,
      right: 5,
      bottom: 5,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.lg - 5,
    },
    top: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      flexShrink: 1,
    },
    serial: {
      ...textStyles.meta,
      fontSize: fontSize.micro,
      letterSpacing: 0.6,
      color: colors.foil,
    },
    amount: {
      ...textStyles.heroAmount,
      color: colors.textPrimary,
      marginTop: spacing.sm + spacing.xs,
      marginBottom: spacing.md - STRIP_PAD,
    },
    stripWrap: {
      height: STRIP_HEIGHT + STRIP_PAD * 2,
      justifyContent: 'center',
    },
    stripClip: {
      height: '100%',
      overflow: 'hidden',
      justifyContent: 'center',
    },
    strip: {
      flexDirection: 'row',
      gap: 2,
      height: STRIP_HEIGHT,
    },
    stripEmpty: {
      flex: 1,
      borderRadius: radius.stamp,
      backgroundColor: colors.raised,
    },
    foot: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.sm + 2 - STRIP_PAD,
    },
    footText: {
      ...textStyles.meta,
      fontSize: fontSize.micro,
      color: colors.textTertiary,
    },
  });
