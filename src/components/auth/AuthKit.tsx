import { useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import { safeBack } from '../../lib/navGuard';
import {
  borderWidth,
  controlHeight,
  fontSize,
  maxFontScale,
  minTouchTarget,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { useNativeEntrance, useNativeShake } from '../motion/useNativeEntrance';
import { IconButton } from '../ui/IconButton';
import { fieldDefaults } from '../ui/TextField';
import { BrandTile, Wordmark } from '../Wordmark';

export const EMAIL_MAX_LENGTH = 254;
export const NAME_MAX_LENGTH = 80;
export const PASSWORD_MAX_LENGTH = 128;

const GUTTER = spacing.lg;

export function sanitizeEmailInput(text: string) {
  return text.replace(/\s+/g, '').slice(0, EMAIL_MAX_LENGTH);
}

export function sanitizeNameInput(text: string) {
  return text.replace(/[\r\n]+/g, ' ').slice(0, NAME_MAX_LENGTH);
}

export function useResetOnBlur(reset: () => void) {
  const [formKey, setFormKey] = useState(0);
  const resetRef = useRef(reset);
  useEffect(() => {
    resetRef.current = reset;
  });
  useFocusEffect(
    useCallback(
      () => () => {
        resetRef.current();
        setFormKey((k) => k + 1);
      },
      [],
    ),
  );
  return formKey;
}

interface AuthShellProps {
  title: string;
  subtitle: string;
  showBack?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export const authPrimaryButton = { minHeight: controlHeight.button + spacing.sm };

export function AuthShell({ title, subtitle, showBack, children, footer }: AuthShellProps) {
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const [brandIn, titleIn, ledeIn, formIn, footerIn] = useNativeEntrance(5);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgPrimary }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.lg },
          ]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          {showBack ? (
            <IconButton
              icon="chevronleft"
              color={colors.textPrimary}
              onPress={() => safeBack()}
              accessibilityLabel={t('common.back')}
              style={styles.back}
            />
          ) : (
            <View style={styles.backSpacer} />
          )}
          <Animated.View style={[styles.brand, brandIn]}>
            <BrandTile size={56} />
            <Wordmark size={textStyles.bodyStrong.fontSize} maxFontSizeMultiplier={maxFontScale.bodyStrong} style={styles.word} />
          </Animated.View>

          <Animated.View style={titleIn}>
            <Text
              style={[textStyles.display, styles.title, { color: colors.textPrimary }]}
              accessibilityRole="header"
              maxFontSizeMultiplier={maxFontScale.display}
            >
              {title}
            </Text>
          </Animated.View>
          <Animated.View style={ledeIn}>
            <Text
              style={[textStyles.body, styles.lede, { color: colors.textSecondary }]}
              maxFontSizeMultiplier={maxFontScale.body}
            >
              {subtitle}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.form, formIn]}>{children}</Animated.View>
          {footer ? <Animated.View style={footerIn}>{footer}</Animated.View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function AuthField({
  label,
  onChangeText,
  maxLength,
  secureTextEntry,
  onFocus,
  onBlur,
  ...props
}: Omit<TextInputProps, 'style'> & { label: string }) {
  const t = useT();
  const colors = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const isSecret = !!secureTextEntry;
  const isEmail = props.keyboardType === 'email-address';
  const kind = isSecret ? 'password' : isEmail ? 'email' : 'name';
  const leading: IconName = isSecret ? 'lock' : isEmail ? 'mail' : 'user';

  function handleChangeText(text: string) {
    if (!onChangeText) return;
    if (isEmail) onChangeText(sanitizeEmailInput(text));
    else if (isSecret) onChangeText(text.replace(/[\r\n]+/g, '').slice(0, PASSWORD_MAX_LENGTH));
    else onChangeText(sanitizeNameInput(text).slice(0, maxLength ?? NAME_MAX_LENGTH));
  }

  return (
    <View>
      <Text
        style={[textStyles.label, styles.label, { color: colors.textSecondary }]}
        maxFontSizeMultiplier={maxFontScale.label}
      >
        {label}
      </Text>
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surface,
            borderColor: focused ? colors.textPrimary : colors.border,
          },
        ]}
      >
        <Icon name={leading} size={20} color={colors.textSecondary} />
        <TextInput
          {...fieldDefaults(kind)}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.textPrimary}
          {...props}
          accessibilityLabel={props.accessibilityLabel ?? label}
          maxLength={
            maxLength ??
            (isEmail ? EMAIL_MAX_LENGTH : isSecret ? PASSWORD_MAX_LENGTH : NAME_MAX_LENGTH)
          }
          multiline={false}
          numberOfLines={1}
          scrollEnabled={false}
          secureTextEntry={isSecret ? !revealed : undefined}
          maxFontSizeMultiplier={maxFontScale.input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          onChangeText={handleChangeText}
          style={[styles.input, { color: colors.textPrimary }]}
        />
        {isSecret && (
          <IconButton
            icon={revealed ? 'eyeOff' : 'eye'}
            iconSize={22}
            color={colors.textPrimary}
            onPress={() => setRevealed((v) => !v)}
            accessibilityLabel={t(revealed ? 'common.password.hide' : 'common.password.show')}
            style={styles.eye}
          />
        )}
      </View>
    </View>
  );
}

export function AuthError({ message }: { message: string | null }) {
  const colors = useTheme();
  const shake = useNativeShake(message);
  if (!message) return null;
  return (
    <Animated.View
      style={[styles.errorRow, shake]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Icon name="warntri" size={16} color={colors.moneyOut} />
      <Text
        style={[textStyles.caption, styles.errorText, { color: colors.moneyOut }]}
        maxFontSizeMultiplier={maxFontScale.caption}
      >
        {message}
      </Text>
    </Animated.View>
  );
}

export function AuthLink({
  label,
  onPress,
  align = 'center',
}: {
  label: string;
  onPress: () => void;
  align?: 'center' | 'right';
}) {
  const colors = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={[styles.link, align === 'right' && styles.linkRight]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        style={[textStyles.bodyStrong, styles.underline, { color: colors.textPrimary }]}
        maxFontSizeMultiplier={maxFontScale.bodyStrong}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function AuthFooter({
  prompt,
  action,
  onPress,
}: {
  prompt: string;
  action: string;
  onPress: () => void;
}) {
  const colors = useTheme();
  return (
    <View style={styles.footer}>
      <Text
        style={[textStyles.body, styles.footerPrompt, { color: colors.textSecondary }]}
        maxFontSizeMultiplier={maxFontScale.body}
      >
        {prompt}
      </Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="link"
        accessibilityLabel={action}
        style={styles.footerLink}
      >
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
          style={[textStyles.bodyStrong, styles.underline, { color: colors.textPrimary }]}
          maxFontSizeMultiplier={maxFontScale.bodyStrong}
        >
          {action}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: GUTTER },
  back: { marginLeft: -spacing.md + 2 },
  backSpacer: { height: minTouchTarget },
  brand: { marginTop: spacing.sm, alignItems: 'flex-start' },
  word: { marginTop: spacing.sm + 2 },
  title: {
    fontSize: fontSize.screenTitle + spacing.sm,
    lineHeight: fontSize.screenTitle + spacing.sm * 2,
    marginTop: spacing.xl,
  },
  lede: { marginTop: spacing.sm },
  form: { marginTop: spacing.xl, gap: spacing.md },
  label: { marginBottom: spacing.xs + 2 },
  field: {
    minHeight: controlHeight.input,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    borderRadius: radius.input,
    borderWidth: borderWidth.hairline,
  },
  input: {
    ...textStyles.input,
    flex: 1,
    minHeight: 50,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  eye: { marginLeft: -spacing.xs },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  errorText: { flexShrink: 1 },
  link: {
    minHeight: controlHeight.dialogButton,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -spacing.sm,
  },
  linkRight: { alignSelf: 'flex-end' },
  underline: { textDecorationLine: 'underline' },
  footer: {
    marginTop: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.xs + 2,
  },
  footerPrompt: { flexShrink: 1, textAlign: 'center' },
  footerLink: {
    minHeight: controlHeight.dialogButton,
    justifyContent: 'center',
    flexShrink: 1,
  },
});
