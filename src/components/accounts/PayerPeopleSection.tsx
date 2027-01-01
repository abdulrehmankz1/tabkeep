import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { sortByRecentActivity, usePeopleBalances } from '../../lib/peopleBalances';
import { spacing } from '../../theme';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';
import { PersonRow } from '../ui/PersonRow';

export interface PayerPeopleSectionProps {
  selectedId?: string;
  onSelect: (personId: string) => void;
}

export function PayerPeopleSection({ selectedId, onSelect }: PayerPeopleSectionProps) {
  const t = useT();
  const { list } = usePeopleBalances();
  const people = useMemo(() => sortByRecentActivity(list), [list]);
  if (people.length === 0) return null;
  return (
    <View style={styles.section} testID="payer-people">
      <AppText variant="label" tone="secondary" accessibilityRole="header" style={styles.heading}>
        {t('people.title')}
      </AppText>
      <Card>
        {people.map((p) => (
          <PersonRow
            key={p.id}
            name={p.name}
            balance={p.balance}
            compact
            selected={p.id === selectedId}
            onPress={() => onSelect(p.id)}
            testID={`payer-person-${p.id}`}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.md, gap: spacing.sm },
  heading: { marginHorizontal: spacing.xs },
});
