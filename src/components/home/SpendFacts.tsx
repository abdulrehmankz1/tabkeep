import { StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { useSettingsStore } from '../../store/useSettingsStore';
import { spacing, useTheme } from '../../theme';
import { useCardSurface } from '../charts';
import { Icon } from '../icons';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

export interface SpendFactsProps {
  todayTotal: number;
  dailyAverage: number;
  onOpenToday: () => void;
  onOpenAverage: () => void;
}

export interface FactTile {
  key: string;
  label: string;
  value: string;
  hint: string;
  onPress: () => void;
}

export function SpendFacts({ todayTotal, dailyAverage, onOpenToday, onOpenAverage }: SpendFactsProps) {
  const t = useT();
  useSettingsStore((s) => s.currencyCode);
  const facts: FactTile[] = [
    {
      key: 'today',
      label: t('dates.today'),
      value: formatAmount(todayTotal),
      hint: t('home.facts.todayA11y'),
      onPress: onOpenToday,
    },
    {
      key: 'average',
      label: t('home.dailyAverage'),
      value: formatAmount(dailyAverage),
      hint: t('home.facts.averageA11y'),
      onPress: onOpenAverage,
    },
  ];

  return <FactTiles facts={facts} />;
}

export function FactTiles({ facts, testID }: { facts: FactTile[]; testID?: string }) {
  const colors = useTheme();
  const surface = useCardSurface();
  return (
    <View style={styles.facts} testID={testID}>
      {facts.map((fact) => (
        <View key={fact.key} style={styles.cell}>
          <Card
            divided={false}
            style={[styles.fact, surface]}
            testID={`${testID ?? 'spend-fact'}-${fact.key}`}
            accessibilityLabel={`${fact.label}, ${fact.value}. ${fact.hint}`}
            onPress={() => {
              haptics.tap();
              fact.onPress();
            }}
          >
            <View style={styles.head}>
              <AppText variant="label" tone="secondary" numberOfLines={1} style={styles.label}>
                {fact.label}
              </AppText>
              <Icon name="chevronright" size={16} color={colors.textTertiary} />
            </View>
            <AppText
              variant="numericMedium"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={styles.factValue}
            >
              {fact.value}
            </AppText>
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: 'row', gap: spacing.stackGap, marginTop: spacing.stackGap },
  cell: { flex: 1, minWidth: 0 },
  fact: { padding: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { flex: 1, minWidth: 0 },
  factValue: { marginTop: spacing.xs },
});
