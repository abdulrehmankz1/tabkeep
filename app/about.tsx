import Constants from 'expo-constants';
import { useMemo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Icon } from '../src/components/icons';
import { DoubleRule } from '../src/components/ledger/LedgerList';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { BrandMark } from '../src/components/Wordmark';
import { haptics } from '../src/lib/haptics';
import { borderWidth, fontFamily, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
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
  const reduceMotion = useReducedMotion();

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('about.title')} />

      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((tb) => (
          <Pressable
            key={tb.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === tb.key }}
            style={[styles.tabBtn, tab === tb.key && styles.tabBtnActive]}
            onPress={() => {
              haptics.select();
              setTab(tb.key);
            }}
          >
            <Text style={[styles.tabText, tab === tb.key && styles.tabTextActive]}>{t(tb.label)}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Animated.View key={tab} entering={reduceMotion ? undefined : FadeIn.duration(180)}>
        {tab === 'Owner' ? (
          <View style={styles.devSection}>
            <View style={styles.ownerHeaderRow}>
              <View style={styles.photoRing}>
                <Image source={require('../assets/developer-photo.png')} style={styles.devPhoto} accessibilityIgnoresInvertColors />
              </View>

              <View style={styles.ownerHeaderInfo}>
                <Text style={styles.devName}>Abdul Rehman</Text>
                <View style={styles.creatorBadge}>
                  <Icon name="check" size={12} color={colors.onBrand} />
                  <Text style={styles.creatorBadgeText}>{t('about.creator')}</Text>
                </View>
                <Text style={styles.devTagline}>{t('about.tagline')}</Text>
              </View>
            </View>

            <Text style={styles.devBio}>{t('about.bio')}</Text>

            <View style={styles.linkRow}>
              <Pressable style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]} onPress={() => Linking.openURL(LINKEDIN_URL)} accessibilityRole="link">
                <Icon name="link" size={16} color={colors.brand} />
                <Text style={styles.linkButtonText}>LinkedIn</Text>
              </Pressable>
              <Pressable style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]} onPress={() => Linking.openURL(`mailto:${EMAIL}`)} accessibilityRole="link">
                <Icon name="mail" size={16} color={colors.brand} />
                <Text style={styles.linkButtonText}>{t('auth.email')}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.appSection}>
            <BrandMark size={72} />
            <Text style={styles.appName}>TabKeep</Text>
            <Text style={styles.version}>{t('about.version', { version })}</Text>
            <View style={styles.ruleWrap}>
              <DoubleRule />
            </View>
            <Text style={styles.body}>{t('about.description')}</Text>
          </View>
        )}
        </Animated.View>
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
    tabs: {
      flexDirection: 'row',
      backgroundColor: colors.raised,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      padding: 3,
      marginHorizontal: spacing.md,
      marginBottom: spacing.md,
    },
    tabBtn: {
      flex: 1,
      minHeight: 38,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabBtnActive: {
      backgroundColor: colors.surface,
      boxShadow: `0 1px 0 ${colors.keyEdge}`,
    },
    tabText: {
      color: colors.textSecondary,
      fontSize: 14.5,
      fontFamily: fontFamily.bodyMedium,
    },
    tabTextActive: {
      color: colors.textPrimary,
      fontFamily: fontFamily.bodySemiBold,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xl,
    },
    devSection: {
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    ownerHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingBottom: spacing.md,
      marginBottom: spacing.md,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    photoRing: {
      width: 84,
      height: 84,
      borderRadius: radius.full,
      borderWidth: 2,
      borderColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    devPhoto: {
      width: 72,
      height: 72,
      borderRadius: radius.full,
    },
    ownerHeaderInfo: {
      flex: 1,
      gap: 6,
    },
    devName: {
      color: colors.textPrimary,
      fontSize: 21,
      lineHeight: 24,
      fontFamily: fontFamily.headingBold,
    },
    creatorBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      backgroundColor: colors.brand,
      borderRadius: radius.full,
      paddingVertical: 4,
      paddingHorizontal: spacing.sm + 2,
    },
    creatorBadgeText: {
      color: colors.onBrand,
      fontSize: 13,
      fontFamily: fontFamily.bodySemiBold,
    },
    devTagline: {
      ...textStyles.caption,
      fontSize: 13.5,
      color: colors.textTertiary,
    },
    devBio: {
      ...textStyles.body,
      fontSize: 15,
      lineHeight: 21,
      color: colors.textSecondary,
      marginBottom: spacing.md,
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
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.md,
      backgroundColor: colors.paper,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    pressed: {
      transform: [{ translateY: 2 }],
      boxShadow: 'none',
    },
    linkButtonText: {
      color: colors.textPrimary,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    appSection: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: spacing.xxl,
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
    ruleWrap: {
      alignSelf: 'stretch',
      marginVertical: spacing.md,
    },
    body: {
      ...textStyles.body,
      fontSize: 15,
      lineHeight: 21,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
