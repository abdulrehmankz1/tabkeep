import { useState } from 'react';
import {
  AuthError,
  AuthField,
  AuthFooter,
  AuthShell,
  authPrimaryButton,
  useResetOnBlur,
} from '../../src/components/auth/AuthKit';
import { ActionButton } from '../../src/components/ui/ActionButton';
import { useT } from '../../src/i18n';
import { haptics } from '../../src/lib/haptics';
import { safeReplace } from '../../src/lib/navGuard';
import { isValidEmail, MIN_PASSWORD_LENGTH } from '../../src/lib/validateEmail';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { useDialogStore } from '../../src/store/useDialogStore';

export default function SignUp() {
  const t = useT();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signUp = useAppFlowStore((s) => s.signUp);
  const formKey = useResetOnBlur(() => {
    setName('');
    setEmail('');
    setPassword('');
    setError(null);
    setSubmitting(false);
  });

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
    const { error: signUpError, needsEmailConfirmation } = await signUp(
      email.trim(),
      password,
      name.trim(),
    );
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
        <AuthFooter
          prompt={t('auth.haveAccount')}
          action={t('auth.signIn.button')}
          onPress={() => safeReplace('/sign-in')}
        />
      }
    >
      <AuthField
        key={`name-${formKey}`}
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
      />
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

      <ActionButton
        label={t('common.continue')}
        onPress={handleSignUp}
        style={authPrimaryButton}
        disabled={disabled}
        loading={submitting}
      />
    </AuthShell>
  );
}
