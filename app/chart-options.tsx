import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LabLedgerBars } from '../src/components/charts/lab/LabLedgerBars';
import { LabMosaic } from '../src/components/charts/lab/LabMosaic';
import { LabRadial } from '../src/components/charts/lab/LabRadial';
import { LabRibbon } from '../src/components/charts/lab/LabRibbon';
import { Card } from '../src/components/ui/Card';
import { AppText } from '../src/components/ui/AppText';
import { useTheme } from '../src/theme';

const RAW = [
  { key: 'Other', label: 'Other', value: 15000, amountText: 'Rs. 15,000', percentText: '53%' },
  { key: 'Rent', label: 'Rent', value: 12000, amountText: 'Rs. 12,000', percentText: '42%' },
  { key: 'Food', label: 'Food', value: 570, amountText: 'Rs. 570', percentText: '2%' },
  { key: 'Bills', label: 'Bills', value: 480, amountText: 'Rs. 480', percentText: '2%' },
  { key: 'Transport', label: 'Transport', value: 300, amountText: 'Rs. 300', percentText: '1%' },
];

function ChartLab() {
  const colors = useTheme();
  const total = 'Rs. 28,350';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgPrimary }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 12 }}>
        <AppText variant="label">1 · Ribbon</AppText>
        <Card><LabRibbon items={RAW} totalText={total} /></Card>
        <AppText variant="label">2 · Radial rings</AppText>
        <Card><LabRadial items={RAW} totalText={total} /></Card>
        <AppText variant="label">3 · Ledger</AppText>
        <Card><LabLedgerBars items={RAW} totalText={total} /></Card>
        <AppText variant="label">4 · Mosaic</AppText>
        <Card><LabMosaic items={RAW} totalText={total} /></Card>
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

export default function ChartOptions() {
  if (!__DEV__) return null;
  return <ChartLab />;
}
