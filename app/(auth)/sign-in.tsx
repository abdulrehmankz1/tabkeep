import { useState } from 'react';
import {
  AuthError,
  AuthField,
  AuthFooter,
  AuthLink,
  AuthShell,
  authPrimaryButton,
  useResetOnBlur,
} from '../../src/components/auth/AuthKit';
import { ActionButton } from '../../src/components/ui/ActionButton';
import { useT } from '../../src/i18n';
import { haptics } from '../../src/lib/haptics';
import { safePush, safeReplace } from '../../src/lib/navGuard';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';

export default function SignIn() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signIn = useAppFlowStore((s) => s.signIn);
  const formKey = useResetOnBlur(() => {
    setEmail('');
    setPassword('');
    setError(null);
    setSubmitting(false);
  });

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
        <AuthFooter
          prompt={t('auth.newHere')}
          action={t('auth.createAccount')}
          onPress={() => safeReplace('/sign-up')}
        />
      }
    >
      <AuthField
        key={`email-${formKey}`}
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
        key={`password-${formKey}`}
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

      <AuthLink
        align="right"
        label={t('auth.forgotPassword')}
        onPress={() => {
          haptics.tap();
          safePush('/forgot-password');
        }}
      />

      <AuthError message={error} />

      <ActionButton
        label={t('auth.signIn.button')}
        onPress={handleSignIn}
        style={authPrimaryButton}
        disabled={disabled}
        loading={submitting}
      />
    </AuthShell>
  );
}
