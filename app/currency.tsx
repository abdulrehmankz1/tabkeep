import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  PageTitle,
  SettingsGroup,
  SettingsNote,
  SettingsRow,
} from '../src/components/settings/SettingsList';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { ScreenHeader } from '../src/components/ui';
import { CURRENCIES } from '../src/data/currencies';
import { useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { safeBack } from '../src/lib/navGuard';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, useTheme } from '../src/theme';

export default function Currency() {
  const t = useT();
  const colors = useTheme();
  const currencyCode = useSettingsStore((s) => s.currencyCode);
  const setCurrency = useSettingsStore((s) => s.setCurrency);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PageTitle title={t('settings.currency.title')} />
        <FadeInUpView index={0}>
          <SettingsGroup style={styles.list}>
            {CURRENCIES.map((c) => (
              <SettingsRow
                key={c.code}
                title={c.name}
                meta={`${c.code} · ${c.symbol}`}
                selected={currencyCode === c.code}
                onPress={() => {
                  haptics.select();
                  setCurrency(c.code);
                  safeBack();
                }}
              />
            ))}
          </SettingsGroup>
        </FadeInUpView>
        <FadeInUpView index={1}>
          <SettingsNote>{t('settings.currency.note')}</SettingsNote>
        </FadeInUpView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  list: { marginTop: spacing.md },
});
