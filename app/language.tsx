import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  PageTitle,
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  TILE_INSET,
} from '../src/components/settings/SettingsList';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { ScreenHeader } from '../src/components/ui';
import { LANGUAGE_LABELS, useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { safeBack } from '../src/lib/navGuard';
import { Language, useSettingsStore } from '../src/store/useSettingsStore';
import { fontFamily, fontSize, radius, spacing, textStyles, useTheme } from '../src/theme';

const OPTIONS: Language[] = ['ur', 'en'];
const GLYPHS: Record<Language, string> = { ur: 'اردو', en: 'Aa' };

export default function LanguageScreen() {
  const t = useT();
  const colors = useTheme();
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PageTitle title={t('settings.language.title')} />
        <FadeInUpView index={0}>
          <SettingsGroup style={styles.list} inset={TILE_INSET}>
            {OPTIONS.map((opt) => (
              <SettingsRow
                key={opt}
                title={LANGUAGE_LABELS[opt]}
                leading={
                  <View
                    style={[styles.glyph, { backgroundColor: colors.bgSurfaceAlt }]}
                    accessible={false}
                    importantForAccessibility="no"
                  >
                    <Text
                      style={[
                        opt === 'ur' ? styles.urdu : styles.latin,
                        { color: colors.textPrimary },
                      ]}
                      allowFontScaling={false}
                    >
                      {GLYPHS[opt]}
                    </Text>
                  </View>
                }
                selected={language === opt}
                onPress={() => {
                  haptics.select();
                  setLanguage(opt);
                  safeBack();
                }}
              />
            ))}
          </SettingsGroup>
        </FadeInUpView>
        <FadeInUpView index={1}>
          <SettingsNote>{t('settings.language.note')}</SettingsNote>
        </FadeInUpView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  list: { marginTop: spacing.md },
  glyph: {
    width: 40,
    height: 40,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  latin: { ...textStyles.subtitle },
  urdu: {
    fontFamily: fontFamily.urdu,
    fontSize: fontSize.title,
    lineHeight: fontSize.title * 2,
    writingDirection: 'rtl',
  },
});
