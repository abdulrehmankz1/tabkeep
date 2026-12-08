import { safePush, safeReplace } from '../../src/lib/navGuard';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthError, AuthField, AuthShell } from '../../src/components/auth/AuthKit';
import { TactileButton } from '../../src/components/ledger/TactileButton';
import { haptics } from '../../src/lib/haptics';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { fontFamily, minTouchTarget, spacing, ThemeColors, useTheme } from '../../src/theme';
import { useT } from '../../src/i18n';

export default function SignIn() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signIn = useAppFlowStore((s) => s.signIn);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  async function handleSignIn() {
    if (submitting || !email.trim() || !password) return;
    setSubmitting(true);
    setError(null);
    const { error: signInError } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (signInError) {
      setError(signInError);
      return;
    }
    haptics.success();
  }

  const disabled = submitting || !email.trim() || !password;

  return (
    <AuthShell
      title={t('auth.signIn.title')}
      subtitle={t('auth.signIn.subtitle')}
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>{t('auth.newHere')}</Text>
          <Pressable style={styles.linkBtn} accessibilityRole="link" onPress={() => safeReplace('/sign-up')}>
            <Text style={styles.footerLink}>{t('auth.createAccount')}</Text>
          </Pressable>
        </View>
      }
    >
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
        placeholder={t('auth.password.placeholder')}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError(null);
        }}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
      />

      <AuthError message={error} />

      <Pressable
        onPress={() => {
          haptics.tap();
          safePush('/forgot-password');
        }}
        style={styles.forgotBtn}
        accessibilityRole="link"
      >
        <Text style={styles.forgotPassword}>{t('auth.forgotPassword')}</Text>
      </Pressable>

      <TactileButton label={t('auth.signIn.button')} onPress={handleSignIn} disabled={disabled} loading={submitting} />
    </AuthShell>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    forgotBtn: {
      alignSelf: 'flex-end',
      minHeight: minTouchTarget,
      justifyContent: 'center',
      marginTop: -spacing.sm,
    },
    forgotPassword: {
      color: colors.brand,
      fontSize: 14.5,
      fontFamily: fontFamily.bodySemiBold,
    },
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
