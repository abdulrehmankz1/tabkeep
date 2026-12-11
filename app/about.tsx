import Constants from 'expo-constants';
import { useMemo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { ScreenHeader } from '../src/components/ui';
import { PageTitle, PillTabs, SurfaceCard } from '../src/components/settings/SettingsList';
import { BrandMark } from '../src/components/Wordmark';
import { haptics } from '../src/lib/haptics';
import {
  borderWidth,
  minTouchTarget,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../src/theme';
import { useT } from '../src/i18n';

const LINKEDIN_URL = 'https://www.linkedin.com/in/abdul-rehman-khanzada-661757237';
const EMAIL = 'khanzadaabdulrehman1@gmail.com';

type Tab = 'Owner' | 'App';
const TABS: { key: Tab; label: string }[] = [
  { key: 'Owner', label: 'about.tab.owner' },
  { key: 'App', label: 'about.tab.app' },
];

export default function About() {
  const t = useT();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [tab, setTab] = useState<Tab>('Owner');

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader />
      <View style={styles.titleWrap}>
        <PageTitle title={t('about.title')} />
      </View>

      <PillTabs
        value={tab}
        onChange={(key) => {
          haptics.select();
          setTab(key);
        }}
        options={TABS.map((tb) => ({ key: tb.key, label: t(tb.label) }))}
        style={styles.tabs}
      />

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <FadeInUpView key={tab}>
          {tab === 'Owner' ? (
            <SurfaceCard padded style={styles.owner}>
              <View style={styles.ownerHeaderRow}>
                <View style={styles.photoRing}>
                  <Image
                    source={require('../assets/developer-photo.png')}
                    style={styles.devPhoto}
                    accessibilityIgnoresInvertColors
                  />
                </View>

                <View style={styles.ownerHeaderInfo}>
                  <Text style={styles.devName}>Abdul Rehman</Text>
                  <View style={styles.creatorBadge}>
                    <Icon name="check" size={12} color={colors.textPrimary} />
                    <Text style={styles.creatorBadgeText}>{t('about.creator')}</Text>
                  </View>
                  <Text style={styles.devTagline}>{t('about.tagline')}</Text>
                </View>
              </View>

              <Text style={styles.devBio}>{t('about.bio')}</Text>

              <View style={styles.linkRow}>
                <Pressable
                  style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
                  onPress={() => Linking.openURL(LINKEDIN_URL)}
                  accessibilityRole="link"
                >
                  <Icon name="link" size={16} color={colors.textPrimary} />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.linkButtonText}>LinkedIn</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
                  onPress={() => Linking.openURL(`mailto:${EMAIL}`)}
                  accessibilityRole="link"
                >
                  <Icon name="mail" size={16} color={colors.textPrimary} />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.linkButtonText}>{t('auth.email')}</Text>
                </Pressable>
              </View>
            </SurfaceCard>
          ) : (
            <SurfaceCard style={styles.appSection}>
              <BrandMark size={72} />
              <Text style={styles.appName}>TabKeep</Text>
              <Text style={styles.version}>{t('about.version', { version })}</Text>
              <Text style={styles.body}>{t('about.description')}</Text>
            </SurfaceCard>
          )}
        </FadeInUpView>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bgPrimary,
    },
    titleWrap: {
      paddingHorizontal: spacing.screen,
      marginBottom: spacing.md,
    },
    tabs: {
      marginHorizontal: spacing.screen,
      marginBottom: spacing.md,
    },
    owner: {
      padding: spacing.md,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: spacing.screen,
      paddingBottom: spacing.xl,
    },
    ownerHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginBottom: spacing.md,
    },
    photoRing: {
      width: 84,
      height: 84,
      borderRadius: radius.full,
      backgroundColor: colors.bgSurfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    devPhoto: {
      width: 76,
      height: 76,
      borderRadius: radius.full,
    },
    ownerHeaderInfo: {
      flex: 1,
      gap: 6,
    },
    devName: {
      color: colors.textPrimary,
      ...textStyles.sheetTitle,
    },
    creatorBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      backgroundColor: colors.bgSurfaceAlt,
      borderRadius: radius.pill,
      paddingVertical: 4,
      paddingHorizontal: spacing.sm + 2,
    },
    creatorBadgeText: {
      color: colors.textPrimary,
      ...textStyles.label,
    },
    devTagline: {
      ...textStyles.caption,
      color: colors.textTertiary,
    },
    devBio: {
      ...textStyles.body,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    linkRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    linkButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: minTouchTarget + 4,
      borderRadius: radius.pill,
      borderWidth: borderWidth.strong,
      borderColor: colors.border,
    },
    pressed: {
      opacity: 0.85,
    },
    linkButtonText: {
      color: colors.textPrimary,
      ...textStyles.bodyStrong,
      flexShrink: 1,
    },
    appSection: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
    },
    appName: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
      marginTop: spacing.sm,
    },
    version: {
      ...textStyles.meta,
      color: colors.textTertiary,
    },
    body: {
      ...textStyles.body,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
