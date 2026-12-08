import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { minTouchTarget, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon } from '../icons';
import { safeBack } from '../../lib/navGuard';

interface ScreenHeaderProps {
  title?: string;
  onBack?: () => void;
  backIcon?: 'chevronleft' | 'x';
  backLabel?: string;
  right?: React.ReactNode;
}

export function ScreenHeader({ title, onBack, backIcon = 'chevronleft', backLabel, right }: ScreenHeaderProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.header}>
      <Pressable
        onPress={onBack ?? (() => safeBack())}
        style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={backLabel ?? t('common.back')}
      >
        <Icon name={backIcon} size={22} color={colors.textPrimary} />
      </Pressable>
      {title ? (
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={styles.spacer} />
      )}
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      paddingHorizontal: spacing.sm,
      gap: spacing.xs,
    },
    iconBtn: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: minTouchTarget / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      backgroundColor: colors.raised,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      flex: 1,
      textAlign: 'center',
    },
    spacer: {
      flex: 1,
    },
    right: {
      minWidth: minTouchTarget,
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
  });
