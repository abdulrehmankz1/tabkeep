import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { MockPerson } from '../../data/mockPeople';
import { useLanguage, useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { monthName } from '../../lib/monthFilter';
import { peopleMonth } from '../../lib/peopleMonth';
import { spacing } from '../../theme';
import { AppText } from '../ui/AppText';
import { SectionHead, SurfaceCard } from './kit';
import { MonthEmpty } from './MonthEmpty';
import { MonthFigures } from './MonthFigures';
import { closingWords, hasEntriesAfter } from './monthView';
import { PeopleListRow } from './PeopleListRow';

interface PeopleMonthViewProps {
  people: readonly MockPerson[];
  monthKey: string;
  offset: number;
  onOpenPerson: (personId: string) => void;
}

export function PeopleMonthView({
  people,
  monthKey,
  offset,
  onOpenPerson,
}: PeopleMonthViewProps) {
  const t = useT();
  const language = useLanguage();
  const month = monthName(offset, language);
  const summary = useMemo(() => peopleMonth(people, monthKey), [people, monthKey]);
  const hasLater = useMemo(
    () => people.some((p) => !p.deletedAt && hasEntriesAfter(p.entries, monthKey)),
    [people, monthKey],
  );
  const closingCopy = closingWords(offset, hasLater, language);

  return (
    <View>
      <SurfaceCard style={styles.totals}>
        <MonthFigures
          figures={[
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
      </SurfaceCard>
      {summary.rows.length === 0 ? (
        <MonthEmpty month={month} />
      ) : (
        <>
          <SectionHead title={closingCopy.label} />
          {closingCopy.note ? (
            <AppText variant="caption" tone="secondary" style={styles.note}>
              {closingCopy.note}
            </AppText>
          ) : null}
          <SurfaceCard>
            {summary.rows.map((row, i) => (
              <PeopleListRow
                key={row.id}
                index={i}
                first={i === 0}
                name={row.name}
                balance={row.closing}
                meta={[
                  t('people.month.rowReceived', { amount: formatAmount(row.received) }),
                  t('people.month.rowGiven', { amount: formatAmount(row.given) }),
                ].join('\n')}
                onPress={() => onOpenPerson(row.id)}
              />
            ))}
          </SurfaceCard>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  totals: { padding: spacing.card },
  note: { marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
});
