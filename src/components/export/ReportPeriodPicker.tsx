import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { dateFromIso, isoDateFor } from '../../lib/dateGroup';
import type { RangePreset, ReportRange } from '../../lib/financeReport';
import { haptics } from '../../lib/haptics';
import { formatPdfDate } from '../../lib/pdfDate';
import { spacing } from '../../theme';
import { FieldChip } from '../composer/DateTimeChips';
import { DatePickerSheet } from '../DatePickerSheet';
import { AppText, Chip } from '../ui';

const PRESETS: RangePreset[] = ['thisMonth', 'lastMonth', 'last3Months', 'allTime'];

interface ReportPeriodPickerProps {
  preset: RangePreset | null;
  range: ReportRange;
  onPreset: (preset: RangePreset) => void;
  onRange: (range: ReportRange) => void;
}

export function ReportPeriodPicker({ preset, range, onPreset, onRange }: ReportPeriodPickerProps) {
  const t = useT();
  const [picking, setPicking] = useState<keyof ReportRange | null>(null);

  function chooseDate(date: Date) {
    const iso = isoDateFor(date);
    onRange(
      picking === 'to'
        ? { from: range.from > iso ? iso : range.from, to: iso }
        : { from: iso, to: range.to < iso ? iso : range.to },
    );
  }

  return (
    <View>
      <AppText variant="subtitle" accessibilityRole="header">
        {t('export.period')}
      </AppText>
      <View style={styles.chips}>
        {PRESETS.map((key) => (
          <Chip
            key={key}
            label={t(`export.preset.${key}`)}
            selected={preset === key}
            onPress={() => {
              haptics.select();
              onPreset(key);
            }}
            testID={`export-preset-${key}`}
          />
        ))}
      </View>
      <View style={styles.dates}>
        {(['from', 'to'] as const).map((side) => {
          const value = formatPdfDate(range[side]);
          return (
            <View key={side} style={styles.date}>
              <AppText variant="meta" tone="tertiary">
                {t(`export.${side}`)}
              </AppText>
              <FieldChip
                icon="calendar"
                value={value}
                accessibilityLabel={`${t(`export.${side}Title`)}, ${value}`}
                onPress={() => {
                  haptics.tap();
                  setPicking(side);
                }}
                testID={`export-${side}`}
              />
            </View>
          );
        })}
      </View>
      <DatePickerSheet
        visible={picking !== null}
        date={dateFromIso(range[picking ?? 'from']) ?? new Date()}
        title={t(`export.${picking ?? 'from'}Title`)}
        onSelect={chooseDate}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  dates: { flexDirection: 'row', gap: spacing.stackGap, marginTop: spacing.md },
  date: { flex: 1, minWidth: 0, gap: spacing.xs },
});
