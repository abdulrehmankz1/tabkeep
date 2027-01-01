import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { MockPerson } from '../../data/mockPeople';
import { useLanguage, useT } from '../../i18n';
import { isSettled } from '../../lib/balance';
import { formatAmount } from '../../lib/money';
import { monthName } from '../../lib/monthFilter';
import { personMonth } from '../../lib/peopleMonth';
import { spacing } from '../../theme';
import { AppText } from '../ui/AppText';
import { signFor, splitAmount, toneForBalance } from '../ui/format';
import { SummaryCard } from '../ui/SummaryCard';
import { MonthEmpty } from './MonthEmpty';
import { MonthFigures } from './MonthFigures';
import { closingWords, hasEntriesAfter } from './monthView';
import { groupEntriesByMonth, runningBalanceWords } from './personStats';
import { PersonTimeline } from './PersonTimeline';

interface PersonMonthViewProps {
  person: MockPerson;
  monthKey: string;
  offset: number;
  todayKey: string;
}

export function PersonMonthView({ person, monthKey, offset, todayKey }: PersonMonthViewProps) {
  const t = useT();
  const language = useLanguage();
  const month = monthName(offset, language);
  const { entries, name } = person;
  const summary = useMemo(() => personMonth(entries, monthKey), [entries, monthKey]);
  const groups = useMemo(
    () => groupEntriesByMonth(entries, language).filter((g) => g.key === monthKey),
    [entries, language, monthKey],
  );
  const { closing } = summary;
  const closingCopy = closingWords(offset, hasEntriesAfter(entries, monthKey), language);
  const tone = toneForBalance(closing);
  const parts = splitAmount(closing);
  const sentence = isSettled(closing)
    ? t('people.hero.allSettled')
    : t(closing > 0 ? 'people.hero.owesYou' : 'people.hero.youOwe', { name });

  return (
    <View>
      <SummaryCard
        testID="person-month-summary"
        tone={tone}
        eyebrow={closingCopy.label}
        eyebrowLines={2}
        valuePrefix={[signFor(tone), parts.symbol].filter(Boolean).join(' ')}
        value={parts.number}
        supporting={sentence}
        supportingTone="primary"
      >
        <MonthFigures
          figures={[
            {
              key: 'opening',
              label: t('people.month.opening'),
              value: runningBalanceWords(t, summary.opening),
            },
            {
              key: 'received',
              label: t('people.month.received', { month }),
              value: formatAmount(summary.received),
            },
            {
              key: 'given',
              label: t('people.month.given', { month }),
              value: formatAmount(summary.given),
            },
          ]}
        />
      </SummaryCard>
      {closingCopy.note ? (
        <AppText variant="caption" tone="secondary" style={styles.note}>
          {closingCopy.note}
        </AppText>
      ) : null}
      {groups.length === 0 ? (
        <MonthEmpty month={month} />
      ) : (
        <View style={styles.entries}>
          <PersonTimeline groups={groups} personId={person.id} todayKey={todayKey} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: spacing.sm, paddingHorizontal: spacing.xs },
  entries: { marginTop: spacing.sm },
});
