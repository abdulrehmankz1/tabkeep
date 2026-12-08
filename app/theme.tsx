import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LedgerRow, LedgerSection } from '../src/components/ledger/LedgerList';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { haptics } from '../src/lib/haptics';
import { ThemePreference, useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';
import { safeBack } from '../src/lib/navGuard';

const OPTIONS: ThemePreference[] = ['dark', 'light', 'system'];

export default function Theme() {
  const t = useT();
  const themePreference = useSettingsStore((s) => s.themePreference);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('settings.theme.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.note}>{t('settings.theme.note')}</Text>
        <LedgerSection>
          {OPTIONS.map((opt) => (
            <LedgerRow
              key={opt}
              title={t(`settings.theme.${opt}`)}
              subtitle={t(`settings.theme.${opt}.desc`)}
              selected={themePreference === opt}
              onPress={() => {
                haptics.select();
                setThemePreference(opt);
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
