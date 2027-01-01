import { StyleSheet } from 'react-native';
import { spacing } from '../../theme';
import { Card } from '../ui/Card';
import { Row } from '../ui/Row';

export interface ClearAccountRowProps {
  label: string;
  body?: string;
  selected: boolean;
  onPress: () => void;
}

export function ClearAccountRow({ label, body, selected, onPress }: ClearAccountRowProps) {
  return (
    <Card style={styles.card}>
      <Row
        icon="x"
        title={label}
        meta={body}
        selected={selected}
        onPress={onPress}
        testID="account-option-none"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.md },
});
