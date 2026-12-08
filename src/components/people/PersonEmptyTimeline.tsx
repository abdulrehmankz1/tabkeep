import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon } from '../icons';
import { KeyButton } from './KeyButton';
import { MarginRule } from './ledger';

interface PersonEmptyTimelineProps {
  name: string;
  onAdd: () => void;
}

export function PersonEmptyTimeline({ name, onAdd }: PersonEmptyTimelineProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.page} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.line}>
            <View style={styles.flex} />
            <MarginRule />
            <View style={styles.amtCol} />
          </View>
        ))}
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{t('people.emptyTimeline.title')}</Text>
        <Text style={styles.body}>{t('people.emptyTimeline.body', { name })}</Text>
        <KeyButton
          face={styles.cta}
          edgeColor={colors.pressEdge}
          onPress={() => {
            haptics.tap();
            onAdd();
          }}
          accessibilityLabel={t('people.emptyTimeline.cta')}
        >
          <Icon name="plus" size={18} color={colors.onBrand} />
          <Text style={styles.ctaText}>{t('people.emptyTimeline.cta')}</Text>
        </KeyButton>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.rule,
      overflow: 'hidden',
    },
    page: {
      paddingHorizontal: spacing.sm + 4,
      opacity: 0.8,
    },
    line: {
      flexDirection: 'row',
      height: 36,
      borderBottomWidth: 1,
      borderBottomColor: colors.ruleSoft,
    },
    flex: {
      flex: 1,
    },
    amtCol: {
      width: 72,
    },
    copy: {
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md + 4,
      paddingBottom: spacing.md + 4,
    },
    title: {
      ...textStyles.title,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    body: {
      ...textStyles.caption,
      fontSize: 14,
      lineHeight: 18,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.md,
      maxWidth: 280,
    },
    cta: {
      gap: spacing.sm,
      minHeight: 48,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.brand,
    },
    ctaText: {
      color: colors.onBrand,
      fontSize: 16,
      fontFamily: fontFamily.bodySemiBold,
    },
  });
