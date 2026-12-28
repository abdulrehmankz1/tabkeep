import { ReactNode, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useLanguage, useT } from '../../i18n';
import { formatDisplayDate, formatDisplayTime } from '../../lib/dateGroup';
import { haptics } from '../../lib/haptics';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../../theme';
import { DatePickerSheet } from '../DatePickerSheet';
import { Icon, IconName } from '../icons';
import { PopPressable } from '../motion/PopPressable';
import { TimePickerSheet } from '../TimePickerSheet';
import { AppText } from '../ui/AppText';

interface DateTimeChipsProps {
  date: Date;
  onChange: (date: Date) => void;
  children?: ReactNode;
}

export function clampToNow(date: Date, now: Date = new Date()): Date {
  return date.getTime() > now.getTime() ? now : date;
}

export interface FieldChipProps {
  value: string;
  icon: IconName;
  iconColor?: string;
  accessibilityLabel: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FieldChip({
  value,
  icon,
  iconColor,
  accessibilityLabel,
  onPress,
  style,
  testID,
}: FieldChipProps) {
  const colors = useTheme();
  return (
    <PopPressable
      popKey={value}
      onPress={onPress}
      disabled={!onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: pressed ? colors.bgSurfaceAlt : colors.bgSurface, borderColor: colors.border },
        style,
      ]}
    >
      <Icon name={icon} size={18} color={iconColor ?? colors.textPrimary} />
      <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant="bodyStrong" style={styles.value}>
        {value}
      </AppText>
    </PopPressable>
  );
}

export function DateTimeChips({ date, onChange, children }: DateTimeChipsProps) {
  const t = useT();
  const language = useLanguage();
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const dateLabel = formatDisplayDate(date, language);
  const timeLabel = formatDisplayTime(date);
  const select = (next: Date) => onChange(clampToNow(next));

  return (
    <View style={styles.row}>
      <FieldChip
        icon="calendar"
        value={dateLabel}
        accessibilityLabel={t('expenses.dateA11y', { value: dateLabel })}
        onPress={() => {
          haptics.tap();
          setOpen('date');
        }}
      />
      <FieldChip
        icon="clock"
        value={timeLabel}
        accessibilityLabel={t('expenses.timeA11y', { value: timeLabel })}
        onPress={() => {
          haptics.tap();
          setOpen('time');
        }}
      />
      {children}
      <DatePickerSheet visible={open === 'date'} date={date} onSelect={select} onClose={() => setOpen(null)} />
      <TimePickerSheet visible={open === 'time'} date={date} onSelect={select} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    flexShrink: 1,
  },
  value: { flexShrink: 1 },
});
