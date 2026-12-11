import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { Icon } from '../../src/components/icons';
import { ActionButton } from '../../src/components/ui/ActionButton';
import { authPrimaryButton } from '../../src/components/auth/AuthKit';
import { BrandTile, Wordmark } from '../../src/components/Wordmark';
import { EntranceView } from '../../src/components/motion/EntranceView';
import { motionDuration } from '../../src/components/motion/tokens';
import { haptics } from '../../src/lib/haptics';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import {
  borderWidth,
  controlHeight,
  fontSize,
  maxFontScale,
  minTouchTarget,
  radius,
  spacing,
  tabularNums,
  textStyles,
  ThemeColors,
  useTheme,
} from '../../src/theme';
import { useT } from '../../src/i18n';

const SLIDES = [
  { icon: 'receipt' as const, title: 'auth.onboarding.s1.title', body: 'auth.onboarding.s1.body' },
  { icon: 'camera' as const, title: 'auth.onboarding.s2.title', body: 'auth.onboarding.s2.body' },
  { icon: 'lock' as const, title: 'auth.onboarding.s3.title', body: 'auth.onboarding.s3.body' },
];

export default function Onboarding() {
  const t = useT();
  const [step, setStep] = useState(0);
  const completeOnboarding = useAppFlowStore((s) => s.completeOnboarding);
  const [alreadyOnboarded] = useState(() => useAppFlowStore.getState().hasOnboarded);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isLast = step === SLIDES.length - 1;
  const reduceMotion = useReducedMotion();

  function finish() {
    haptics.success();
    completeOnboarding();
    router.replace('/sign-up');
  }

  function handleNext() {
    haptics.select();
    if (isLast) {
      finish();
    } else {
      setStep((s) => s + 1);
    }
  }

  if (alreadyOnboarded) return <Redirect href="/sign-in" />;

  const { icon, title, body } = SLIDES[step];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <BrandTile size={36} />
          <Wordmark
            size={textStyles.subtitle.fontSize}
            maxFontSizeMultiplier={maxFontScale.subtitle}
          />
        </View>
        <Pressable onPress={finish} style={styles.skipBtn} accessibilityRole="button">
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.skip} maxFontSizeMultiplier={maxFontScale.bodyStrong}>
            {t('auth.onboarding.skip')}
          </Text>
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <EntranceView
          key={step}
          style={styles.content}
          enabled={!reduceMotion}
          duration={motionDuration.slow}
          translateX={25}
        >
          <View style={styles.iconTile}>
            <Icon name={icon} size={30} color={colors.textPrimary} />
          </View>
          <Text style={styles.counter} maxFontSizeMultiplier={maxFontScale.label}>
            {`${step + 1} / ${SLIDES.length}`}
          </Text>
          <Text
            style={styles.title}
            accessibilityRole="header"
            maxFontSizeMultiplier={maxFontScale.display}
          >
            {t(title)}
          </Text>
          <Text style={styles.body} maxFontSizeMultiplier={maxFontScale.bodyLarge}>
            {t(body)}
          </Text>
        </EntranceView>
      </ScrollView>

      <View style={styles.footer}>
        <View
          style={styles.progress}
          accessible
          accessibilityLabel={`${step + 1} / ${SLIDES.length}`}
        >
          {SLIDES.map((_, i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
          ))}
        </View>
        <ActionButton
          label={isLast ? t('auth.onboarding.getStarted') : t('common.next')}
          onPress={handleNext}
          style={authPrimaryButton}
        />
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bgPrimary,
    },
    header: {
      minHeight: controlHeight.header,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      flexShrink: 1,
    },
    skipBtn: {
      minHeight: minTouchTarget,
      minWidth: minTouchTarget,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    skip: {
      ...textStyles.bodyStrong,
      color: colors.textPrimary,
      textDecorationLine: 'underline',
    },
    scroll: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xxl,
    },
    content: {
      gap: spacing.sm,
    },
    iconTile: {
      width: 64,
      height: 64,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.borderSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    counter: {
      ...textStyles.label,
      ...tabularNums,
      color: colors.textSecondary,
    },
    title: {
      ...textStyles.display,
      fontSize: fontSize.screenTitle + spacing.sm,
      lineHeight: fontSize.screenTitle + spacing.sm * 2,
      color: colors.textPrimary,
    },
    body: {
      ...textStyles.bodyLarge,
      color: colors.textSecondary,
    },
    footer: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
      gap: spacing.lg,
    },
    progress: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    dot: {
      width: spacing.sm,
      height: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.border,
    },
    dotActive: {
      width: spacing.lg,
      backgroundColor: colors.textPrimary,
    },
  });
