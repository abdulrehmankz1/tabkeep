import { StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { signedAmountLabel } from '../../lib/accountActivity';
import { cashflowBars } from '../../lib/incomeForm';
import { formatAmount } from '../../lib/money';
import { borderWidth, radius, spacing, useTheme } from '../../theme';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

export const CASHFLOW_BAR_HEIGHT = 8;

export interface IncomeVsSpentCardProps {
  income: number;
  spent: number;
  onPress?: () => void;
}

export function IncomeVsSpentCard({ income, spent, onPress }: IncomeVsSpentCardProps) {
  const t = useT();
  const colors = useTheme();
  const { incomeShare, spentShare, net } = cashflowBars(income, spent);
  const netText = signedAmountLabel(net, formatAmount);
  const rows = [
    {
      key: 'income',
      label: t('income.reports.income'),
      amount: income,
      share: incomeShare,
      color: colors.moneyIn,
    },
    {
      key: 'spent',
      label: t('income.reports.spent'),
      amount: spent,
      share: spentShare,
      color: colors.moneyOut,
    },
  ];
  return (
    <Card
      divided={false}
      testID="income-vs-spent"
      onPress={onPress}
      accessibilityLabel={`${t('income.reports.title')}. ${t('income.reports.a11y', {
        income: formatAmount(income),
        spent: formatAmount(spent),
        net: netText,
      })}`}
      style={[styles.card, { backgroundColor: colors.bgSurface }]}
    >
      <AppText variant="label" tone="secondary" numberOfLines={1}>
        {t('income.reports.title')}
      </AppText>
      {rows.map((row) => (
        <View key={row.key} style={styles.row}>
          <View style={styles.head}>
            <AppText variant="bodyStrong" numberOfLines={1} style={styles.label}>
              {row.label}
            </AppText>
            <AppText variant="numericSmall" numberOfLines={1}>
              {formatAmount(row.amount)}
            </AppText>
          </View>
          <View style={[styles.track, { backgroundColor: colors.bgSurfaceAlt }]}>
            <View
              testID={`income-vs-spent-${row.key}-bar`}
              style={[
                styles.bar,
                {
                  width: `${Math.round(row.share * 100)}%`,
                  backgroundColor: row.color,
                },
              ]}
            />
          </View>
        </View>
      ))}
      <View style={[styles.net, { borderTopColor: colors.borderSoft }]}>
        <AppText variant="bodyStrong" numberOfLines={1} style={styles.label}>
          {t('income.reports.net')}
        </AppText>
        <AppText
          variant="numeric"
          numberOfLines={1}
          testID="income-vs-spent-net"
          color={net < 0 ? colors.moneyOut : net > 0 ? colors.moneyIn : colors.textPrimary}
        >
          {netText}
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, marginTop: spacing.stackGap, gap: spacing.sm },
  row: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1, minWidth: 0 },
  track: { height: CASHFLOW_BAR_HEIGHT, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { height: CASHFLOW_BAR_HEIGHT, borderRadius: radius.pill },
  net: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: borderWidth.hairline,
  },
});
