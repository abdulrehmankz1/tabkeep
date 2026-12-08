import { MIN_PASSWORD_LENGTH } from '../../src/lib/validateEmail';
import { isValidEmail } from '../../src/lib/validateEmail';
import { safeReplace } from '../../src/lib/navGuard';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthError, AuthField, AuthShell } from '../../src/components/auth/AuthKit';
import { TactileButton } from '../../src/components/ledger/TactileButton';
import { haptics } from '../../src/lib/haptics';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { useDialogStore } from '../../src/store/useDialogStore';
import { fontFamily, minTouchTarget, spacing, ThemeColors, useTheme } from '../../src/theme';
import { useT } from '../../src/i18n';

export default function SignUp() {
  const t = useT();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signUp = useAppFlowStore((s) => s.signUp);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  async function handleSignUp() {
    if (submitting || !name.trim() || !email.trim() || !password) return;
    if (!isValidEmail(email)) {
      setError(t('auth.error.invalidEmail'));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.reset.tooShort'));
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: signUpError, needsEmailConfirmation } = await signUp(email.trim(), password, name.trim());
    setSubmitting(false);
    if (signUpError) {
      setError(signUpError);
      return;
    }
    haptics.success();
    if (needsEmailConfirmation) {
      useDialogStore.getState().show({
        title: t('auth.checkEmail'),
        message: t('auth.signUp.sent', { email: email.trim() }),
        confirmText: t('common.gotIt'),
        onConfirm: () => safeReplace('/sign-in'),
      });
    }
  }

  const disabled = submitting || !name.trim() || !email.trim() || !password;

  return (
    <AuthShell
      title={t('auth.signUp.title')}
      subtitle={t('auth.signUp.subtitle')}
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>{t('auth.haveAccount')}</Text>
          <Pressable style={styles.linkBtn} accessibilityRole="link" onPress={() => safeReplace('/sign-in')}>
            <Text style={styles.footerLink}>{t('auth.signIn.button')}</Text>
          </Pressable>
        </View>
      }
    >
      <AuthField
        label={t('auth.name')}
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        placeholder={t('auth.name.placeholder')}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        maxLength={60}
      />
      <AuthField
        label={t('auth.email')}
        placeholder={t('auth.email.placeholder')}
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setError(null);
        }}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <AuthField
        label={t('auth.password')}
        placeholder={t('auth.password.placeholder.new')}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError(null);
        }}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />

      <AuthError message={error} />

      <TactileButton label={t('common.continue')} onPress={handleSignUp} disabled={disabled} loading={submitting} />
    </AuthShell>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    footerRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.lg,
    },
    linkBtn: {
      minHeight: minTouchTarget,
      justifyContent: 'center',
    },
    footerText: {
      color: colors.textSecondary,
      fontSize: 15,
      fontFamily: fontFamily.body,
    },
    footerLink: {
      color: colors.brand,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
  });
