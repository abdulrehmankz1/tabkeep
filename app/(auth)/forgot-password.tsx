import { isValidEmail } from '../../src/lib/validateEmail';
import { useState } from 'react';
import { AuthError, AuthField, AuthShell, authPrimaryButton, useResetOnBlur } from '../../src/components/auth/AuthKit';
import { ActionButton } from '../../src/components/ui/ActionButton';
import { haptics } from '../../src/lib/haptics';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { useDialogStore } from '../../src/store/useDialogStore';
import { useT } from '../../src/i18n';
import { safeBack } from '../../src/lib/navGuard';

export default function ForgotPassword() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sendPasswordResetEmail = useAppFlowStore((s) => s.sendPasswordResetEmail);

  const formKey = useResetOnBlur(() => {
    setEmail('');
    setError(null);
    setSubmitting(false);
  });

  async function handleSendResetLink() {
    if (submitting || !email.trim()) return;
    if (!isValidEmail(email)) {
      setError(t('auth.error.invalidEmail'));
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: resetError } = await sendPasswordResetEmail(email.trim());
    setSubmitting(false);
    if (resetError) {
      setError(resetError);
      return;
    }
    haptics.success();
    useDialogStore.getState().show({
      title: t('auth.checkEmail'),
      message: t('auth.forgot.sent', { email: email.trim() }),
      confirmText: t('common.done'),
      onConfirm: () => safeBack(),
    });
  }

  return (
    <AuthShell
      title={t('auth.forgot.title')}
      subtitle={t('auth.forgot.subtitle')}
      showBack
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

      <AuthError message={error} />

      <ActionButton
        label={t('auth.forgot.send')}
        onPress={handleSendResetLink}
        style={authPrimaryButton}
        disabled={submitting || !email.trim()}
        loading={submitting}
      />
    </AuthShell>
  );
}
