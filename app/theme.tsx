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
import { useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { safeBack } from '../src/lib/navGuard';
import { ThemePreference, useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, useTheme } from '../src/theme';

const OPTIONS: ThemePreference[] = ['dark', 'light', 'system'];

export default function Theme() {
  const t = useT();
  const colors = useTheme();
  const themePreference = useSettingsStore((s) => s.themePreference);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PageTitle title={t('settings.theme.title')} />
        <FadeInUpView index={0}>
          <SettingsGroup style={styles.list}>
            {OPTIONS.map((opt) => (
              <SettingsRow
                key={opt}
                title={t(`settings.theme.${opt}`)}
                meta={t(`settings.theme.${opt}.desc`)}
                selected={themePreference === opt}
                onPress={() => {
                  haptics.select();
                  setThemePreference(opt);
                  safeBack();
                }}
              />
            ))}
          </SettingsGroup>
        </FadeInUpView>
        <FadeInUpView index={1}>
          <SettingsNote>{t('settings.theme.note')}</SettingsNote>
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
