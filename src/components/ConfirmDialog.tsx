import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown } from 'react-native-reanimated';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { useDialogStore } from '../store/useDialogStore';
import { borderWidth, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';

export function ConfirmDialog() {
  const t = useT();
  const { visible, title, message, confirmText, destructive, confirm, cancel } = useDialogStore();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  function handleConfirm() {
    haptics.tap();
    confirm();
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={cancel}>
      <View style={styles.overlay}>
        <Animated.View
          style={StyleSheet.absoluteFill}
          entering={FadeIn.duration(140).easing(Easing.out(Easing.quad))}
        >
          <Pressable style={styles.overlayBackdrop} onPress={cancel} />
        </Animated.View>
        <Animated.View
          style={styles.card}
          entering={FadeInDown.duration(220).easing(Easing.bezier(...motion.easing))}
          accessibilityRole="alert"
        >
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, styles.cancelButton, pressed && styles.pressed]}
              onPress={cancel}
            >
              <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                styles.confirmButton,
                destructive && styles.confirmButtonDestructive,
                pressed && styles.pressed,
              ]}
              onPress={handleConfirm}
            >
              <Text style={[styles.confirmButtonText, destructive && styles.confirmButtonTextDestructive]}>
                {confirmText}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    overlayBackdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlay,
    },
    card: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.bgSurface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      borderRadius: radius.lg,
      padding: spacing.md + 4,
      boxShadow: `0 12px 30px -14px ${colors.shadow}`,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      marginBottom: spacing.sm,
    },
    message: {
      ...textStyles.body,
      color: colors.textSecondary,
      paddingBottom: spacing.md,
      marginBottom: spacing.md,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.borderSoft,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.sm + 4,
    },
    button: {
      flex: 1,
      minHeight: 48,
      paddingHorizontal: spacing.sm + 4,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      transform: [{ translateY: 2 }],
      boxShadow: 'none',
    },
    cancelButton: {
      backgroundColor: colors.bgSurface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    cancelButtonText: {
      ...textStyles.button,
      fontSize: 15,
      color: colors.textPrimary,
    },
    confirmButton: {
      backgroundColor: colors.brand,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    confirmButtonDestructive: {
      backgroundColor: colors.moneyOutSoft,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    confirmButtonText: {
      ...textStyles.button,
      fontSize: 15,
      color: colors.onBrand,
    },
    confirmButtonTextDestructive: {
      color: colors.moneyOut,
    },
  });
