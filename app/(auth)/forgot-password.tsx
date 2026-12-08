import { isValidEmail } from '../../src/lib/validateEmail';
import { useState } from 'react';
import { AuthError, AuthField, AuthShell } from '../../src/components/auth/AuthKit';
import { ScreenHeader } from '../../src/components/ledger/ScreenHeader';
import { TactileButton } from '../../src/components/ledger/TactileButton';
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
      showBrand={false}
      header={<ScreenHeader />}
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

      <AuthError message={error} />

      <TactileButton
        label={t('auth.forgot.send')}
        icon="mail"
        onPress={handleSendResetLink}
        disabled={submitting || !email.trim()}
        loading={submitting}
      />
    </AuthShell>
  );
}
