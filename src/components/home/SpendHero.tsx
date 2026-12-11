import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { useSettingsStore } from '../../store/useSettingsStore';
import { maxFontScale, spacing, textStyles, useTheme } from '../../theme';
import { useCardSurface } from '../charts';
import { Icon } from '../icons';
import { useRevealCount } from '../motion/useRevealCount';
import { AppText, Card, splitAmount } from '../ui';

export interface SpendHeroProps {
  month: string;
  monthTotal: number;
  todayTotal: number;
  onPress: () => void;
}

const PREFIX_SCALE = 0.5;

export function SpendHero({ month, monthTotal, todayTotal, onPress }: SpendHeroProps) {
  const t = useT();
  const colors = useTheme();
  useSettingsStore((s) => s.currencyCode);
  const shown = useRevealCount(Math.abs(monthTotal));
  const { symbol, number } = splitAmount(shown);

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={t('home.openReportsA11y', {
        month,
        amount: formatAmount(monthTotal),
        today: formatAmount(todayTotal),
      })}
    >
      <View style={styles.head}>
        <AppText variant="label" tone="secondary" style={styles.label}>
          {t('home.spentInMonth', { month })}
        </AppText>
        <Icon name="chevronright" size={20} color={colors.textTertiary} />
      </View>
      <Text
        style={[textStyles.heroAmount, styles.amount, { color: colors.textPrimary }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={maxFontScale.heroAmount}
      >
        <Text style={[styles.prefix, { color: colors.textSecondary }]}>{`${symbol} `}</Text>
        {number}
      </Text>
    </Pressable>
  );
}

export interface SpendFactsProps {
  todayTotal: number;
  dailyAverage: number;
}

export function SpendFacts({ todayTotal, dailyAverage }: SpendFactsProps) {
  const t = useT();
  const surface = useCardSurface();
  useSettingsStore((s) => s.currencyCode);
  const facts = [
    { key: 'today', label: t('dates.today'), value: formatAmount(todayTotal) },
    { key: 'average', label: t('home.dailyAverage'), value: formatAmount(dailyAverage) },
  ];

  return (
    <View style={styles.facts}>
      {facts.map((fact) => (
        <Card key={fact.key} divided={false} style={[styles.fact, surface]}>
          <View accessible accessibilityLabel={`${fact.label}, ${fact.value}`}>
            <AppText variant="label" tone="secondary">
              {fact.label}
            </AppText>
            <AppText
              variant="numericMedium"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={styles.factValue}
            >
              {fact.value}
            </AppText>
          </View>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: 48, marginBottom: spacing.stackGap },
  pressed: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  label: { flex: 1, minWidth: 0 },
  amount: { marginTop: spacing.sm },
  prefix: { fontSize: textStyles.heroAmount.fontSize * PREFIX_SCALE },
  facts: { flexDirection: 'row', gap: spacing.stackGap, marginTop: spacing.stackGap },
  fact: { flex: 1, minWidth: 0, padding: spacing.screen },
  factValue: { marginTop: spacing.sm },
});

export { styles as spendHeroStyles };
