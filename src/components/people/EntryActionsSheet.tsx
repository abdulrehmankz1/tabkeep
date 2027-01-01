import { ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../../theme';
import { OptionRow } from '../OptionSheet';
import { AppText } from '../ui/AppText';
import { BottomSheet } from '../ui/BottomSheet';
import { Card } from '../ui/Card';
import { EntryActionOption } from './entryActions';

interface EntryActionsSheetProps {
  visible: boolean;
  title: string;
  summary: string;
  note?: string;
  options: EntryActionOption[];
  closeLabel: string;
  onClose: () => void;
}

export function EntryActionsSheet({ visible, title, summary, note, options, onClose }: EntryActionsSheetProps) {
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppText variant="bodyMedium" numberOfLines={2}>
          {summary}
        </AppText>
        {!!note && (
          <AppText variant="caption" tone="secondary" numberOfLines={2}>
            {note}
          </AppText>
        )}
        <Card style={styles.card}>
          {options.map((o) => (
            <OptionRow
              key={o.key}
              option={{ key: o.key, icon: o.icon, title: o.title, body: o.body, danger: o.destructive, disabled: o.disabled, onPress: o.onPress }}
            />
          ))}
        </Card>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing.sm },
  card: { marginTop: spacing.sm },
});
