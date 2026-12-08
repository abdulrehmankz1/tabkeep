import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { fontFamily, spacing, ThemeColors, useTheme } from '../../theme';
import { Icon } from '../icons';
import { KeyButton } from './KeyButton';

interface PersonActionsProps {
  name: string;
  onGave: () => void;
  onGot: () => void;
}

export function PersonActions({ name, onGave, onGot }: PersonActionsProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.row}>
      <KeyButton
        style={styles.grow}
        face={[styles.button, { backgroundColor: colors.moneyOutSoft }]}
        edgeColor={colors.moneyOut}
        accessibilityLabel={t('people.gaveA11y', { name })}
        onPress={() => {
          haptics.tap();
          onGave();
        }}
      >
        <Icon name="arrowup" size={20} color={colors.moneyOut} />
        <Text style={[styles.text, { color: colors.moneyOut }]} numberOfLines={1}>
          {t('people.gave')}
        </Text>
      </KeyButton>
      <KeyButton
        style={styles.grow}
        face={[styles.button, { backgroundColor: colors.moneyInSoft }]}
        edgeColor={colors.moneyIn}
        accessibilityLabel={t('people.gotA11y', { name })}
        onPress={() => {
          haptics.tap();
          onGot();
        }}
      >
        <Icon name="arrowdown" size={20} color={colors.moneyIn} />
        <Text style={[styles.text, { color: colors.moneyIn }]} numberOfLines={1}>
          {t('people.got')}
        </Text>
      </KeyButton>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.sm + 4,
    },
    grow: {
      flex: 1,
    },
    button: {
      gap: spacing.sm,
      minHeight: 52,
      paddingHorizontal: spacing.sm,
    },
    text: {
      fontSize: 17,
      fontFamily: fontFamily.bodySemiBold,
      color: colors.textPrimary,
    },
  });
