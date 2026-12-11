import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useT } from '../i18n';
import { haptics } from '../lib/haptics';
import { useDialogStore } from '../store/useDialogStore';
import {
  borderWidth,
  controlHeight,
  maxFontScale,
  motion,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../theme';
import { EnterView } from './motion/EnterView';
import { useSystemReduceMotion } from './motion/useSystemReduceMotion';
import { ActionButton } from './ui/ActionButton';

export const STACK_LABEL_LENGTH = 14;
export const STACK_MAX_WIDTH = 360;
export const DIALOG_MAX_WIDTH = 360;

export function shouldStackButtons(labels: string[], width: number) {
  return width < STACK_MAX_WIDTH || labels.some((label) => label.length > STACK_LABEL_LENGTH);
}

export function dialogWidth(screenWidth: number): number {
  return Math.min(screenWidth - spacing.screen * 2, DIALOG_MAX_WIDTH);
}

export function ConfirmDialog() {
  const t = useT();
  const { visible, title, message, confirmText, destructive, confirm, cancel } = useDialogStore();
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useSystemReduceMotion();

  const cancelText = t('common.cancel');
  const stacked = shouldStackButtons([cancelText, confirmText], width);

  function handleConfirm() {
    haptics.tap();
    confirm();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={cancel}
    >
      <View style={styles.overlay}>
        <EnterView style={StyleSheet.absoluteFill} enabled={!reduceMotion} duration={140}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={cancel}
            accessibilityRole="button"
            accessibilityLabel={cancelText}
          />
        </EnterView>
        <EnterView
          style={[
            styles.card,
            {
              width: dialogWidth(width),
              backgroundColor: colors.bgElevated,
              borderColor: colors.borderSoft,
            },
          ]}
          enabled={!reduceMotion}
          duration={motion.fade}
          fromScale={0.96}
          accessibilityRole="alert"
          accessibilityViewIsModal
        >
          <Text
            style={[styles.title, !message && styles.titleOnly, { color: colors.textPrimary }]}
            maxFontSizeMultiplier={maxFontScale.sheetTitle}
          >
            {title}
          </Text>
          {!!message && (
            <Text
              style={[styles.message, { color: colors.textSecondary }]}
              maxFontSizeMultiplier={maxFontScale.body}
            >
              {message}
            </Text>
          )}
          <View style={stacked ? styles.buttonColumn : styles.buttonRow}>
            <ActionButton
              label={cancelText}
              onPress={cancel}
              variant="secondary"
              flex={!stacked}
              style={styles.button}
              testID="dialog-cancel"
            />
            <ActionButton
              label={confirmText}
              onPress={handleConfirm}
              variant={destructive ? 'danger' : 'primary'}
              fill
              flex={!stacked}
              style={styles.button}
              testID="dialog-confirm"
            />
          </View>
        </EnterView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: radius.sheet,
    borderWidth: borderWidth.hairline,
    padding: spacing.lg,
  },
  title: {
    ...textStyles.sheetTitle,
    marginBottom: spacing.sm,
  },
  titleOnly: {
    marginBottom: spacing.lg,
  },
  message: {
    ...textStyles.body,
    marginBottom: spacing.lg,
  },
  buttonColumn: {
    flexDirection: 'column-reverse',
    gap: spacing.stackGap,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.stackGap,
  },
  button: {
    minHeight: controlHeight.dialogButton,
    paddingHorizontal: spacing.md,
  },
});
