import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Icon } from '../../src/components/icons';
import { DoubleRule } from '../../src/components/ledger/LedgerList';
import { TactileButton } from '../../src/components/ledger/TactileButton';
import { Wordmark } from '../../src/components/Wordmark';
import { haptics } from '../../src/lib/haptics';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { borderWidth, fontFamily, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';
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
        <Wordmark size={32} />
        <Pressable onPress={finish} style={styles.skipBtn} accessibilityRole="button">
          <Text style={styles.skip}>{t('auth.onboarding.skip')}</Text>
        </Pressable>
      </View>

      <Animated.View key={step} style={styles.content} entering={reduceMotion ? undefined : FadeIn.duration(220)}>
        <View style={styles.plate}>
          <Text style={styles.serial}>{`${String(step + 1).padStart(2, '0')} / ${String(SLIDES.length).padStart(2, '0')}`}</Text>
          <View style={styles.iconCircle}>
            <Icon name={icon} size={44} color={colors.brand} />
          </View>
          <View style={styles.plateRule}>
            <DoubleRule tone="margin" />
          </View>
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {t(title)}
        </Text>
        <Text style={styles.body}>{t(body)}</Text>
      </Animated.View>

      <View style={styles.footer}>
        <View style={styles.dots} accessible accessibilityLabel={`${step + 1} / ${SLIDES.length}`}>
          {SLIDES.map((_, i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
          ))}
        </View>
        <TactileButton label={isLast ? t('auth.onboarding.getStarted') : t('common.next')} onPress={handleNext} />
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    skipBtn: {
      minHeight: minTouchTarget,
      minWidth: minTouchTarget,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    skip: {
      color: colors.textSecondary,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    content: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    plate: {
      alignSelf: 'stretch',
      alignItems: 'center',
      gap: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
      marginBottom: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    serial: {
      ...textStyles.meta,
      color: colors.foil,
      letterSpacing: 1,
      alignSelf: 'flex-start',
      marginLeft: spacing.md,
    },
    iconCircle: {
      width: 112,
      height: 112,
      borderRadius: radius.full,
      backgroundColor: colors.brandSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plateRule: {
      alignSelf: 'stretch',
      marginHorizontal: spacing.lg,
    },
    title: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    body: {
      ...textStyles.body,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    footer: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
      gap: spacing.lg,
    },
    dots: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: spacing.xs + 2,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: radius.full,
      backgroundColor: colors.rule,
    },
    dotActive: {
      width: 20,
      backgroundColor: colors.brand,
    },
  });
