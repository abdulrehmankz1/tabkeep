import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LedgerRow, LedgerSection } from '../src/components/ledger/LedgerList';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { CURRENCIES } from '../src/data/currencies';
import { haptics } from '../src/lib/haptics';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';
import { safeBack } from '../src/lib/navGuard';

export default function Currency() {
  const t = useT();
  const currencyCode = useSettingsStore((s) => s.currencyCode);
  const setCurrency = useSettingsStore((s) => s.setCurrency);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('settings.currency.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.note}>{t('settings.currency.note')}</Text>
        <LedgerSection>
          {CURRENCIES.map((c) => (
            <LedgerRow
              key={c.code}
              title={c.name}
              value={`${c.code} · ${c.symbol}`}
              selected={currencyCode === c.code}
              onPress={() => {
                haptics.select();
                setCurrency(c.code);
                safeBack();
              }}
            />
          ))}
        </LedgerSection>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xl,
    },
    note: {
      ...textStyles.caption,
      fontSize: 14,
      lineHeight: 19,
      color: colors.textSecondary,
      marginTop: spacing.xs,
      marginBottom: -spacing.sm,
    },
  });
