import { StyleSheet, View } from 'react-native';
import { useLanguage, useT } from '../../i18n';
import { formatDisplayDate } from '../../lib/dateGroup';
import { IncomingRequest, mirrorSnapshot } from '../../lib/entryRequest';
import { formatAmount } from '../../lib/money';
import { spacing } from '../../theme';
import { Avatar } from '../Avatar';
import { AppText } from '../ui/AppText';
import { AmountText } from '../ui/AmountText';
import { Card } from '../ui/Card';

interface DetailProps {
  label: string;
  value: string;
}

function Detail({ label, value }: DetailProps) {
  return (
    <View style={styles.detail} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
      <AppText variant="bodyMedium">{value}</AppText>
    </View>
  );
}

export function IncomingRequestCard({ request }: { request: IncomingRequest }) {
  const t = useT();
  const language = useLanguage();
  const mine = mirrorSnapshot(request.snapshot);
  const received = mine.direction === 'received';
  const params = {
    name: request.ownerName ?? t('requests.unknownName'),
    amount: formatAmount(mine.amount),
  };
  const sentence = t(received ? 'requests.youGot' : 'requests.youGave', params);
  return (
    <Card divided={false} padded style={styles.card} testID="incoming-request-card">
      <View style={styles.from}>
        {!!request.ownerName && <Avatar name={request.ownerName} photo={null} size={44} />}
        <AppText variant="bodyStrong" style={styles.grow}>
          {request.ownerName ? t('requests.from', params) : t('requests.fromUnknown')}
        </AppText>
      </View>
      <AmountText
        amount={mine.amount}
        tone={received ? 'in' : 'out'}
        role="numericLarge"
        fit
        accessibilityLabel={sentence}
      />
      <View style={styles.words}>
        <AppText variant="bodyStrong">{sentence}</AppText>
        <AppText tone="secondary">
          {t(received ? 'requests.youOwe' : 'requests.owesYou', params)}
        </AppText>
      </View>
      <Detail
        label={t('requests.date')}
        value={formatDisplayDate(new Date(mine.occurredAt), language)}
      />
      {!!mine.note && <Detail label={t('requests.note')} value={mine.note} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  from: { flexDirection: 'row', alignItems: 'center', gap: spacing.stackGap },
  grow: { flex: 1, minWidth: 0 },
  words: { gap: spacing.xs },
  detail: { gap: 2 },
});
