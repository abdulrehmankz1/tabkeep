import { useMemo } from 'react';
import { Calendar, DateData, LocaleConfig } from 'react-native-calendars';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Language, translate, useLanguage, useT } from '../i18n';
import { borderWidth, fontFamily, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';
import { Icon } from './icons';

interface DatePickerSheetProps {
  visible: boolean;
  date: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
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

export function DatePickerSheet({ visible, date, onSelect, onClose }: DatePickerSheetProps) {
  const language = useLanguage();
  const t = useT();
  const insets = useSafeAreaInsets();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useCalendarLocale(language);

  function handleDayPress(day: DateData) {
    onSelect(new Date(day.year, day.month - 1, day.day, date.getHours(), date.getMinutes()));
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.overlayBackdrop} onPress={onClose} accessibilityLabel={t('expenses.close')} />
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {t('expenses.selectDate')}
            </Text>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeButton, pressed && styles.closeButtonPressed]}
              accessibilityRole="button"
              accessibilityLabel={t('expenses.close')}
            >
              <Icon name="x" size={22} color={colors.textSecondary} strokeWidth={1.6} />
            </Pressable>
          </View>
          <Calendar
            key={language}
            current={toDateString(date)}
            initialDate={toDateString(date)}
            onDayPress={handleDayPress}
            markedDates={{ [toDateString(date)]: { selected: true } }}
            theme={{
              calendarBackground: colors.surface,
              textSectionTitleColor: colors.textTertiary,
              dayTextColor: colors.textPrimary,
              textDisabledColor: colors.textTertiary,
              todayTextColor: colors.foil,
              todayBackgroundColor: colors.foilSoft,
              selectedDayBackgroundColor: colors.brand,
              selectedDayTextColor: colors.onBrand,
              monthTextColor: colors.textPrimary,
              arrowColor: colors.textPrimary,
              textDayFontFamily: fontFamily.bodyMedium,
              textMonthFontFamily: fontFamily.headingSemiBold,
              textDayHeaderFontFamily: fontFamily.bodySemiBold,
              textDayFontSize: 14,
              textMonthFontSize: 17,
              textDayHeaderFontSize: 11,
            }}
            style={styles.calendar}
          />
        </View>
      </View>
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
      paddingHorizontal: spacing.sm,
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 48,
      paddingLeft: spacing.sm,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
    },
    closeButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeButtonPressed: {
      backgroundColor: colors.raised,
    },
    calendar: {
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.ruleSoft,
      paddingBottom: spacing.sm,
    },
  });
