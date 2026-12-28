import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ReminderSetting } from '../src/components/export/ReminderSetting';
import { ReportPeriodPicker } from '../src/components/export/ReportPeriodPicker';
import { ReportPreview } from '../src/components/export/ReportPreview';
import { ReportSectionToggles } from '../src/components/export/ReportSectionToggles';
import { useReportExport } from '../src/components/export/useReportExport';
import { ActionButton, AppText, ScreenHeader, SegmentedUnderline } from '../src/components/ui';
import { useT } from '../src/i18n';
import {
  buildFinanceReport,
  isReportEmpty,
  monthRange,
  presetRange,
  type RangePreset,
  type ReportRange,
} from '../src/lib/financeReport';
import type { ReportFormat } from '../src/lib/financeReportExport';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useIncomeStore } from '../src/store/useIncomeStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, useTheme } from '../src/theme';

const FORMATS: { key: ReportFormat; label: string }[] = [
  { key: 'pdf', label: 'PDF' },
  { key: 'csv', label: 'CSV' },
];
const CAN_DOWNLOAD = Platform.OS === 'android';

interface Period {
  preset: RangePreset | null;
  range: ReportRange;
}

function initialPeriod(month?: string, preset?: string): Period {
  const offset = preset === 'lastMonth' ? 1 : Math.max(0, Math.floor(Number(month) || 0));
  return {
    preset: offset === 0 ? 'thisMonth' : offset === 1 ? 'lastMonth' : null,
    range: monthRange(offset),
  };
}

export default function ExportReport() {
  const params = useLocalSearchParams<{ month?: string; preset?: string }>();
  const t = useT();
  const colors = useTheme();
  useSettingsStore((s) => s.currencyCode);
  const expenses = useExpensesStore((s) => s.expenses);
  const people = usePeopleStore((s) => s.people);
  const incomes = useIncomeStore((s) => s.incomes);
  const includePeople = useSettingsStore((s) => s.reportPeople);
  const includeIncome = useSettingsStore((s) => s.reportIncome);
  const [{ preset, range }, setPeriod] = useState(() => initialPeriod(params.month, params.preset));
  const [format, setFormat] = useState<ReportFormat>('pdf');

  const source = useMemo(() => ({ expenses, people, incomes }), [expenses, people, incomes]);
  const report = useMemo(
    () => buildFinanceReport(source, range, { people: includePeople, income: includeIncome }),
    [source, range, includePeople, includeIncome],
  );
  const empty = isReportEmpty(report);
  const { working, share, download } = useReportExport(report, format);

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.bgPrimary }]}
      edges={['top', 'bottom']}
    >
      <ScreenHeader title={t('export.title')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ReportPeriodPicker
          preset={preset}
          range={range}
          onPreset={(next) => setPeriod({ preset: next, range: presetRange(next, source) })}
          onRange={(next) => setPeriod({ preset: null, range: next })}
        />
        <ReportSectionToggles />
        <AppText variant="subtitle" accessibilityRole="header" style={styles.heading}>
          {t('export.preview')}
        </AppText>
        <ReportPreview report={report} />
        <AppText variant="subtitle" accessibilityRole="header" style={styles.heading}>
          {t('export.format')}
        </AppText>
        <SegmentedUnderline options={FORMATS} value={format} onChange={setFormat} />
        <ReminderSetting />
      </ScrollView>

      <View style={styles.footer}>
        {empty ? (
          <AppText variant="caption" tone="secondary" align="center">
            {t('export.empty')}
          </AppText>
        ) : null}
        <View style={styles.actions}>
          {CAN_DOWNLOAD ? (
            <ActionButton
              flex
              icon="download"
              label={t('export.download')}
              onPress={download}
              loading={working === 'download'}
              disabled={empty || working === 'share'}
              testID="export-download"
            />
          ) : null}
          <ActionButton
            flex
            variant={CAN_DOWNLOAD ? 'secondary' : 'primary'}
            icon="share"
            label={t('export.share')}
            onPress={share}
            loading={working === 'share'}
            disabled={empty || working === 'download'}
            testID="export-share"
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.section,
  },
  heading: { marginTop: spacing.lg, marginBottom: spacing.sm },
  footer: { paddingHorizontal: spacing.screen, paddingVertical: spacing.stackGap, gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.stackGap },
});
