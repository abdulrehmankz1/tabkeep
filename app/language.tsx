import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LedgerRow, LedgerSection } from '../src/components/ledger/LedgerList';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { haptics } from '../src/lib/haptics';
import { LANGUAGE_LABELS, useT } from '../src/i18n';
import { Language, useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { safeBack } from '../src/lib/navGuard';

const OPTIONS: Language[] = ['ur', 'en'];

export default function LanguageScreen() {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('settings.language.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.note}>{t('settings.language.note')}</Text>
        <LedgerSection>
          {OPTIONS.map((opt) => (
            <LedgerRow
              key={opt}
              icon="languages"
              title={LANGUAGE_LABELS[opt]}
              value={opt.toUpperCase()}
              selected={language === opt}
              onPress={() => {
                haptics.select();
                setLanguage(opt);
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
