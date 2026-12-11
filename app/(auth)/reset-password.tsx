import { MIN_PASSWORD_LENGTH } from '../../src/lib/validateEmail';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AuthError, AuthField, AuthShell, authPrimaryButton, useResetOnBlur } from '../../src/components/auth/AuthKit';
import { ActionButton } from '../../src/components/ui/ActionButton';
import { haptics } from '../../src/lib/haptics';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { useDialogStore } from '../../src/store/useDialogStore';
import { useT } from '../../src/i18n';

export default function ResetPassword() {
  const t = useT();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const updatePassword = useAppFlowStore((s) => s.updatePassword);
  const signOut = useAppFlowStore((s) => s.signOut);
  const passwordRecovery = useAppFlowStore((s) => s.passwordRecovery);

  const formKey = useResetOnBlur(() => {
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setSubmitting(false);
  });

  useEffect(() => {
    if (!passwordRecovery) router.replace('/sign-in');
  }, [passwordRecovery]);

  async function handleUpdatePassword() {
    if (submitting || !password || !confirmPassword) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.reset.tooShort'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.reset.mismatch'));
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: updateError } = await updatePassword(password);
    setSubmitting(false);
    if (updateError) {
      setError(updateError);
      return;
    }
    haptics.success();
    useDialogStore.getState().show({
      title: t('auth.reset.updated'),
      message: t('auth.reset.updatedMsg'),
      confirmText: t('common.continue'),
      onConfirm: () => {},
    });
  }

  async function handleCancel() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await signOut();
      router.replace('/sign-in');
    } catch {
      setError(t('auth.reset.cancelFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')}>
      <AuthField
        key={`password-${formKey}`}
        label={t('auth.reset.newPassword')}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError(null);
        }}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <AuthField
        key={`confirm-${formKey}`}
        label={t('auth.reset.confirmPassword')}
        value={confirmPassword}
        onChangeText={(text) => {
          setConfirmPassword(text);
          setError(null);
        }}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />

      <AuthError message={error} />

      <ActionButton
        label={t('auth.reset.update')}
        onPress={handleUpdatePassword}
        style={authPrimaryButton}
        disabled={submitting || !password || !confirmPassword}
        loading={submitting}
      />
      <ActionButton label={t('common.cancel')} onPress={handleCancel} variant="ghost" disabled={submitting} />
    </AuthShell>
  );
}
