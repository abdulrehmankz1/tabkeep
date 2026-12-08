import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { borderWidth, fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';

interface TimePickerSheetProps {
  visible: boolean;
  date: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
}

const ITEM_HEIGHT = 40;
const VISIBLE_ROWS = 5;
const PADDING_ROWS = Math.floor(VISIBLE_ROWS / 2);

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['AM', 'PM'];

type Styles = ReturnType<typeof createStyles>;

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<string>);

const WheelItem = memo(function WheelItem({
  label,
  index,
  scrollY,
  onPress,
  styles,
}: {
  label: string;
  index: number;
  scrollY: Animated.Value;
  onPress: (index: number) => void;
  styles: Styles;
}) {
  const center = index * ITEM_HEIGHT;
  const range = [center - ITEM_HEIGHT * 2, center - ITEM_HEIGHT, center, center + ITEM_HEIGHT, center + ITEM_HEIGHT * 2];
  const opacity = scrollY.interpolate({ inputRange: range, outputRange: [0.18, 0.5, 1, 0.5, 0.18], extrapolate: 'clamp' });
  const scale = scrollY.interpolate({ inputRange: range, outputRange: [0.72, 0.86, 1, 0.86, 0.72], extrapolate: 'clamp' });
  const rotateX = scrollY.interpolate({ inputRange: range, outputRange: ['-55deg', '-28deg', '0deg', '28deg', '55deg'], extrapolate: 'clamp' });

  return (
    <Pressable onPress={() => onPress(index)}>
      <Animated.View style={[styles.wheelItem, { opacity, transform: [{ perspective: 400 }, { rotateX }, { scale }] }]}>
        <Text style={styles.wheelText}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
});

function WheelColumn({
  data,
  initialIndex,
  onChange,
  styles,
}: {
  data: string[];
  initialIndex: number;
  onChange: (index: number) => void;
  styles: Styles;
}) {
  const listRef = useRef<FlatList<string>>(null);
  const [scrollY] = useState(() => new Animated.Value(initialIndex * ITEM_HEIGHT));
  const [tracker] = useState(() => ({ index: initialIndex }));

  const handleTick = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      const index = Math.max(0, Math.min(data.length - 1, Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT)));
      if (index !== tracker.index) {
        // eslint-disable-next-line react-hooks/immutability
        tracker.index = index;
        onChange(index);
        haptics.select();
      }
    },
    [data.length, onChange, tracker],
  );

  const handleScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: handleTick }),
    [scrollY, handleTick],
  );

  function scrollToIndex(index: number) {
    listRef.current?.scrollToOffset({ offset: index * ITEM_HEIGHT, animated: true });
  }

  return (
    <AnimatedFlatList
      ref={listRef}
      data={data}
      keyExtractor={(item) => item}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_HEIGHT}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onScroll={handleScroll}
      style={{ height: ITEM_HEIGHT * VISIBLE_ROWS }}
      contentContainerStyle={{ paddingVertical: ITEM_HEIGHT * PADDING_ROWS }}
      initialScrollIndex={initialIndex}
      getItemLayout={(_, i) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * i, index: i })}
      renderItem={({ item, index }) => (
        <WheelItem label={item} index={index} scrollY={scrollY} onPress={scrollToIndex} styles={styles} />
      )}
    />
  );
}

function TimePickerContent({
  date,
  onSelect,
  onClose,
  styles,
}: {
  date: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
  styles: Styles;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const hour24 = date.getHours();
  const initialPeriod = hour24 >= 12 ? 1 : 0;
  const initialHour = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const initialHourIndex = HOURS.indexOf(String(initialHour));
  const initialMinute = date.getMinutes();

  const hourIndex = useRef(initialHourIndex);
  const minuteIndex = useRef(initialMinute);
  const periodIndex = useRef(initialPeriod);
  const setHourIndex = useCallback((i: number) => {
    hourIndex.current = i;
  }, []);
  const setMinuteIndex = useCallback((i: number) => {
    minuteIndex.current = i;
  }, []);
  const setPeriodIndex = useCallback((i: number) => {
    periodIndex.current = i;
  }, []);

  function handleDone() {
    const hour12 = Number(HOURS[hourIndex.current]);
    const isPM = periodIndex.current === 1;
    const hour24Result = isPM ? (hour12 === 12 ? 12 : hour12 + 12) : hour12 === 12 ? 0 : hour12;
    const next = new Date(date);
    next.setHours(hour24Result, minuteIndex.current, 0, 0);
    onSelect(next);
    onClose();
  }

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.overlayBackdrop} onPress={onClose} accessibilityLabel={t('expenses.close')} />
      <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]} accessibilityViewIsModal>
        <View style={styles.handle} />
        <Text style={styles.title} accessibilityRole="header">
          {t('dates.selectTime')}
        </Text>

        <View style={styles.wheelRow}>
          <View style={styles.highlightBar} pointerEvents="none" />
          <WheelColumn data={HOURS} initialIndex={initialHourIndex} onChange={setHourIndex} styles={styles} />
          <Text style={styles.colon}>:</Text>
          <WheelColumn data={MINUTES} initialIndex={initialMinute} onChange={setMinuteIndex} styles={styles} />
          <View style={styles.periodColumn}>
            <WheelColumn data={PERIODS} initialIndex={initialPeriod} onChange={setPeriodIndex} styles={styles} />
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [styles.doneButton, pressed && styles.doneButtonPressed]}
          onPress={handleDone}
          accessibilityRole="button"
          accessibilityLabel={t('dates.done')}
        >
          <Text style={styles.doneButtonText}>{t('dates.done')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function TimePickerSheet({ visible, date, onSelect, onClose }: TimePickerSheetProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible && <TimePickerContent date={date} onSelect={onSelect} onClose={onClose} styles={styles} />}
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayBackdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.md,
      boxShadow: `0 -12px 40px -12px ${colors.shadow}`,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.rule,
      alignSelf: 'center',
      marginTop: spacing.sm,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      lineHeight: 48,
    },
    wheelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    highlightBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: ITEM_HEIGHT * PADDING_ROWS,
      height: ITEM_HEIGHT,
      borderRadius: radius.md,
      backgroundColor: colors.raised,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    wheelItem: {
      height: ITEM_HEIGHT,
      width: 56,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wheelText: {
      ...textStyles.numericLarge,
      fontSize: 21,
      color: colors.textPrimary,
    },
    colon: {
      color: colors.textTertiary,
      fontSize: 21,
      fontFamily: fontFamily.monoSemiBold,
      marginHorizontal: 2,
    },
    periodColumn: {
      marginLeft: spacing.sm,
    },
    doneButton: {
      backgroundColor: colors.brand,
      borderRadius: radius.md,
      height: 52,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.md,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    doneButtonPressed: {
      transform: [{ translateY: 3 }],
      boxShadow: 'none',
    },
    doneButtonText: {
      ...textStyles.button,
      fontSize: 17,
      color: colors.onBrand,
    },
  });
