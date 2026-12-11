import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { PersonBalance, sortByRecentActivity, usePeopleBalances } from '../../lib/peopleBalances';
import { showSaveError } from '../../lib/saveError';
import { usePeopleStore } from '../../store/usePeopleStore';
import { borderWidth, radius, spacing, useTheme } from '../../theme';
import { AppText } from '../ui/AppText';
import { BottomSheet } from '../ui/BottomSheet';
import { Card } from '../ui/Card';
import { PersonRow } from '../ui/PersonRow';
import { Row } from '../ui/Row';
import { FIELD_MAX_LENGTH, SearchField } from '../ui/TextField';

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function matchPeople(list: PersonBalance[], query: string): PersonBalance[] {
  const q = normalizeName(query);
  const sorted = sortByRecentActivity(list);
  return q ? sorted.filter((p) => normalizeName(p.name).includes(q)) : sorted;
}

export function canAddFromQuery(list: PersonBalance[], query: string): boolean {
  const q = normalizeName(query);
  return !!q && !list.some((p) => normalizeName(p.name) === q);
}

interface PersonPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  onPick: (personId: string) => void;
}

export function PersonPickerSheet({ visible, onClose, onPick }: PersonPickerSheetProps) {
  const t = useT();
  const colors = useTheme();
  const { height } = useWindowDimensions();
  const { list } = usePeopleBalances();
  const addPerson = usePeopleStore((s) => s.addPerson);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false);
  const matches = useMemo(() => matchPeople(list, query), [list, query]);
  const canAdd = canAddFromQuery(list, query);
  const newName = query.trim().replace(/\s+/g, ' ');

  function close() {
    setQuery('');
    onClose();
  }

  function pick(id: string) {
    setQuery('');
    onPick(id);
  }

  async function addNew() {
    if (addingRef.current || !canAdd) return;
    addingRef.current = true;
    setAdding(true);
    try {
      const id = await addPerson(newName);
      haptics.success();
      pick(id);
    } catch (error) {
      showSaveError('person', error);
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={close} title={t('expenses.picker.title')}>
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('expenses.picker.search')}
        maxLength={FIELD_MAX_LENGTH.name}
        returnKeyType="done"
        accessibilityLabel={t('expenses.picker.search')}
      />
      <ScrollView
        style={{ maxHeight: height * 0.5 }}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {canAdd && (
          <Card style={[styles.card, { borderColor: colors.border }]}>
            <Row
              icon="plus"
              title={t('expenses.picker.addNew', { name: newName })}
              titleLines={2}
              disabled={adding}
              chevron={false}
              onPress={addNew}
            />
          </Card>
        )}
        {matches.length > 0 && (
          <Card style={[styles.card, { borderColor: colors.border }]}>
            {matches.map((p) => (
              <PersonRow
                key={p.id}
                name={p.name}
                balance={p.balance}
                compact
                onPress={() => pick(p.id)}
              />
            ))}
          </Card>
        )}
        {list.length === 0 && !canAdd && (
          <AppText variant="caption" tone="secondary" align="center" style={styles.empty}>
            {t('expenses.picker.empty')}
          </AppText>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.stackGap, paddingTop: spacing.xs, paddingBottom: spacing.xs },
  empty: { paddingVertical: spacing.lg },
  card: { borderRadius: radius.card, borderWidth: borderWidth.hairline },
});
