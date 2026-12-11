import { StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { useT } from '../i18n';
import { maxFontScale, radius, spacing, textStyles, useTheme } from '../theme';
import { Icon } from './icons';
import { EntranceView } from './motion/EntranceView';
import { useSystemReduceMotion } from './motion/useSystemReduceMotion';
import { ActionButton } from './ui/ActionButton';

export interface ErrorStateProps {
  title?: string;
  body: string;
  onRetry: () => void;
  style?: StyleProp<ViewStyle>;
}

export function ErrorState({ title, body, onRetry, style }: ErrorStateProps) {
  const t = useT();
  const colors = useTheme();
  const reduceMotion = useSystemReduceMotion();
  return (
    <EntranceView
      enabled={!reduceMotion}
      duration={250}
      translateY={8}
      style={[
        styles.wrap,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
        style,
      ]}
      accessibilityRole="alert"
    >
      <EntranceView
        enabled={!reduceMotion}
        duration={250}
        scale={0.9}
        style={[styles.badge, { backgroundColor: colors.moneyOutSoft }]}
      >
        <Icon name="warntri" size={26} color={colors.moneyOut} />
      </EntranceView>
      <Text
        style={[styles.title, { color: colors.textPrimary }]}
        maxFontSizeMultiplier={maxFontScale.sheetTitle}
      >
        {title ?? t('common.somethingWrong')}
      </Text>
      <Text
        style={[styles.body, { color: colors.textSecondary }]}
        maxFontSizeMultiplier={maxFontScale.body}
      >
        {body}
      </Text>
      <ActionButton
        label={t('common.retry')}
        onPress={onRetry}
        variant="secondary"
        style={styles.retry}
      />
    </EntranceView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.sm,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...textStyles.sheetTitle, marginTop: spacing.sm, textAlign: 'center' },
  body: { ...textStyles.body, textAlign: 'center' },
  retry: { marginTop: spacing.md, alignSelf: 'stretch' },
});
