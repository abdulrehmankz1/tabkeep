import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import type { MockPerson } from '../../data/mockPeople';
import { PERSON_NAME_MAX_LENGTH } from '../../db/repositories/people';
import { useT } from '../../i18n';
import { spacing } from '../../theme';
import { Avatar } from '../Avatar';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { Card } from '../ui/Card';
import { Row } from '../ui/Row';
import { SearchField, TextField } from '../ui/TextField';
import { findMatchingPerson, PersonChoice, selectablePeople } from './incomingPerson';
import { matchesQuery } from './peopleList';

const SEARCH_THRESHOLD = 6;
const NEW_PERSON = 'new';

interface IncomingPersonSheetProps {
  visible: boolean;
  people: MockPerson[];
  ownerName: string | null;
  busy: boolean;
  onConfirm: (choice: PersonChoice) => void;
  onClose: () => void;
}

type PickerProps = Omit<IncomingPersonSheetProps, 'visible' | 'onClose'>;

function PersonPicker({ people, ownerName, busy, onConfirm }: PickerProps) {
  const t = useT();
  const options = useMemo(() => selectablePeople(people), [people]);
  const [selected, setSelected] = useState<string | null>(
    () => findMatchingPerson(options, ownerName)?.id ?? (options.length === 0 ? NEW_PERSON : null),
  );
  const [name, setName] = useState((ownerName ?? '').slice(0, PERSON_NAME_MAX_LENGTH));
  const [query, setQuery] = useState('');
  const shown = options.filter((p) => p.id === selected || matchesQuery(p.name, query));
  const creating = selected === NEW_PERSON;
  const ready = creating ? !!name.trim() : options.some((p) => p.id === selected);

  function confirm() {
    if (!ready || !selected) return;
    onConfirm(
      creating ? { kind: 'new', name: name.trim() } : { kind: 'existing', personId: selected },
    );
  }

  return (
    <>
      {options.length > SEARCH_THRESHOLD && (
        <SearchField value={query} onChangeText={setQuery} placeholder={t('requests.who.search')} />
      )}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Card>
          <Row
            title={t('requests.who.new')}
            icon="plus"
            selected={creating}
            onPress={() => setSelected(NEW_PERSON)}
            testID="incoming-person-new"
          />
          {shown.map((person) => (
            <Row
              key={person.id}
              title={person.name}
              meta={person.phone}
              leading={<Avatar name={person.name} photo={null} size={40} />}
              selected={person.id === selected}
              onPress={() => setSelected(person.id)}
              testID={`incoming-person-${person.id}`}
            />
          ))}
        </Card>
      </ScrollView>
      {creating && (
        <TextField
          kind="name"
          label={t('requests.who.newName')}
          value={name}
          onChangeText={setName}
          maxLength={PERSON_NAME_MAX_LENGTH}
        />
      )}
      <ActionButton
        label={t('requests.who.confirm')}
        onPress={confirm}
        disabled={!ready}
        loading={busy}
        testID="incoming-person-confirm"
      />
    </>
  );
}

export function IncomingPersonSheet({ visible, onClose, ...picker }: IncomingPersonSheetProps) {
  const t = useT();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('requests.who.title')}
      subtitle={t('requests.who.subtitle')}
      contentStyle={styles.content}
      testID="incoming-person-sheet"
    >
      <PersonPicker {...picker} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.stackGap },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
