import { useT } from '../../i18n';
import type { FinanceReport } from '../../lib/financeReport';
import { formatAmount } from '../../lib/money';
import { useTheme } from '../../theme';
import { Card, Row } from '../ui';

export function ReportPreview({ report }: { report: FinanceReport }) {
  const t = useT();
  const colors = useTheme();
  const { expenses, people, income, net } = report;
  return (
    <Card style={{ backgroundColor: colors.bgSurface }}>
      <Row title={t('export.spent')} value={formatAmount(expenses.total)} />
      {people ? <Row title={t('export.gave')} value={formatAmount(people.gave)} /> : null}
      {people ? <Row title={t('export.received')} value={formatAmount(people.received)} /> : null}
      {income ? <Row title={t('export.income')} value={formatAmount(income.total)} /> : null}
      {net !== null ? (
        <Row
          title={t(net < 0 ? 'export.loss' : net > 0 ? 'export.saved' : 'export.even')}
          value={formatAmount(net)}
          valueColor={net < 0 ? colors.moneyOut : net > 0 ? colors.moneyIn : undefined}
          testID="export-net"
        />
      ) : null}
    </Card>
  );
}
