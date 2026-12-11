import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme';
import { Card, Hairline } from '../ui/Card';
import { Row, RowProps } from '../ui/Row';
import { SectionHead } from '../people/kit';

export function LedgerSection({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {!!label && <SectionHead title={label} />}
      <Card>{children}</Card>
    </View>
  );
}

export function DoubleRule() {
  return <Hairline inset={0} />;
}

export interface LedgerRowProps extends Omit<RowProps, 'meta'> {
  subtitle?: string;
}

export function LedgerRow({ subtitle, chevron = true, selected, ...rest }: LedgerRowProps) {
  return (
    <Row
      {...rest}
      meta={subtitle}
      selected={selected}
      chevron={selected === undefined ? chevron : false}
    />
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.section },
});
