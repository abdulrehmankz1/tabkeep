import { Calendar, DateData, LocaleConfig } from 'react-native-calendars';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Language, translate, useLanguage, useT } from '../i18n';
import { controlHeight, fontFamily, radius, spacing, textStyles, useTheme } from '../theme';
import { AppText } from './ui/AppText';
import { BottomSheet } from './ui/BottomSheet';
import { IconButton } from './ui/IconButton';

interface DatePickerSheetProps {
  visible: boolean;
  date: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
  future?: boolean;
  title?: string;
}

const range = (n: number, from = 0) => Array.from({ length: n }, (_, i) => i + from);

function registerLocale(language: Language) {
  LocaleConfig.locales[language] = {
    monthNames: range(12, 1).map((m) => translate(language, `dates.monthLong.${m}`)),
    monthNamesShort: range(12, 1).map((m) => translate(language, `dates.month.${m}`)),
    dayNames: range(7).map((d) => translate(language, `dates.weekday.${d}`)),
    dayNamesShort: range(7).map((d) => translate(language, `dates.weekdayShort.${d}`)),
    today: translate(language, 'dates.today'),
  };
}

function useCalendarLocale(language: Language) {
  LocaleConfig.defaultLocale = language;
}

registerLocale('en');
registerLocale('ur');

function toDateString(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DatePickerSheet({
  visible,
  date,
  onSelect,
  onClose,
  future = false,
  title,
}: DatePickerSheetProps) {
  const language = useLanguage();
  const t = useT();
  const colors = useTheme();

  useCalendarLocale(language);

  const today = toDateString(new Date());
  const [shownMonth, setShownMonth] = useState(() => toDateString(date).slice(0, 7));

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setShownMonth(toDateString(date).slice(0, 7));
  }

  function handleDayPress(day: DateData) {
    const now = new Date();
    if (future) {
      if (day.dateString < toDateString(now)) return;
      onSelect(new Date(day.year, day.month - 1, day.day, 12, 0));
      onClose();
      return;
    }
    if (day.dateString > toDateString(now)) return;
    const next = new Date(day.year, day.month - 1, day.day, date.getHours(), date.getMinutes());
    onSelect(next.getTime() > now.getTime() ? now : next);
    onClose();
  }

  return (
    <BottomSheet dismissKeyboard visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <AppText variant="sheetTitle" accessibilityRole="header" style={styles.title}>
          {title ?? t('expenses.selectDate')}
        </AppText>
        <IconButton icon="x" accessibilityLabel={t('expenses.close')} onPress={onClose} />
      </View>
      <Calendar
        key={language}
        current={toDateString(date)}
        initialDate={toDateString(date)}
        maxDate={future ? undefined : today}
        minDate={future ? today : undefined}
        disableAllTouchEventsForDisabledDays
        disableArrowRight={!future && shownMonth >= today.slice(0, 7)}
        disableArrowLeft={future && shownMonth <= today.slice(0, 7)}
        onMonthChange={(m: DateData) => setShownMonth(m.dateString.slice(0, 7))}
        onDayPress={handleDayPress}
        markedDates={{ [toDateString(date)]: { selected: true } }}
        style={[styles.calendar, { backgroundColor: colors.bgElevated }]}
        theme={{
          calendarBackground: colors.bgElevated,
          textSectionTitleColor: colors.textTertiary,
          dayTextColor: colors.textPrimary,
          textDisabledColor: colors.border,
          todayTextColor: colors.textPrimary,
          todayBackgroundColor: colors.bgSurfaceAlt,
          selectedDayBackgroundColor: colors.textPrimary,
          selectedDayTextColor: colors.bgPrimary,
          monthTextColor: colors.textPrimary,
          arrowColor: colors.textPrimary,
          disabledArrowColor: colors.border,
          textDayFontFamily: fontFamily.bodyMedium,
          textMonthFontFamily: fontFamily.bodySemiBold,
          textDayHeaderFontFamily: fontFamily.bodyMedium,
          textDayFontSize: textStyles.body.fontSize,
          textMonthFontSize: textStyles.subtitle.fontSize,
          textDayHeaderFontSize: textStyles.meta.fontSize,
          textDayFontWeight: '400',
          textMonthFontWeight: '400',
          textDayHeaderFontWeight: '400',
        }}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: controlHeight.iconButton,
    marginRight: -spacing.sm,
  },
  title: { flex: 1 },
  calendar: { borderRadius: radius.card, paddingTop: spacing.xs },
});
