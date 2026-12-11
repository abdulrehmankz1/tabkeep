import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { Monogram, PageTitle, SurfaceCard } from '../src/components/settings/SettingsList';
import { ActionButton, ScreenHeader, TextField } from '../src/components/ui';
import { useT } from '../src/i18n';
import { phoneEditIssue, phoneErrorKey } from '../src/lib/contactPhone';
import { haptics } from '../src/lib/haptics';
import { safeBack } from '../src/lib/navGuard';
import { pickProfilePhoto, PhotoSource } from '../src/lib/profilePhoto';
import { useDialogStore } from '../src/store/useDialogStore';
import { useProfile, useProfileStore } from '../src/store/useProfileStore';
import { showUndo, useSnackbarStore } from '../src/store/useSnackbarStore';
import { radius, spacing, useResolvedTheme, useTheme } from '../src/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Profile() {
  const t = useT();
  const colors = useTheme();
  const spinnerColor = useResolvedTheme() === 'dark' ? colors.textPrimary : colors.bgSurface;
  const profile = useProfile();
  const save = useProfileStore((s) => s.save);
  const reset = useProfileStore((s) => s.reset);

  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [photo, setPhoto] = useState<string | null>(profile.photo);
  const [busy, setBusy] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneRef = useRef<TextInput>(null);
  const photoUndo = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (photoUndo.current !== null) useSnackbarStore.getState().hide(photoUndo.current);
    },
    [],
  );

  const emailInvalid = email.trim().length > 0 && !EMAIL_PATTERN.test(email.trim());
  const phoneIssue = phoneEditIssue(phone, profile.phone);
  const phoneErrorId = phoneErrorKey(phoneIssue, phoneTouched);
  const dirty =
    name.trim() !== profile.name ||
    email.trim() !== profile.email ||
    phone.trim() !== profile.phone ||
    photo !== profile.photo;
  const canSave = dirty && !emailInvalid && !busy;

  async function handlePick(source: PhotoSource) {
    if (busy) return;
    haptics.tap();
    setBusy(true);
    const result = await pickProfilePhoto(source);
    setBusy(false);
    if (result.ok) {
      setPhoto(result.dataUri);
      haptics.select();
    } else if (result.reason === 'denied') {
      useDialogStore.getState().show({
        title: t('account.profile.cameraTitle'),
        message: t('account.profile.cameraMsg'),
        confirmText: t('common.gotIt'),
        onConfirm: () => {},
      });
    } else if (result.reason === 'failed') {
      useDialogStore.getState().show({
        title: t('account.profile.photoFailedTitle'),
        message: t('account.profile.photoFailedMsg'),
        confirmText: t('common.ok'),
        onConfirm: () => {},
      });
    }
  }

  function handleSave() {
    if (!canSave) return;
    if (phoneIssue) {
      setPhoneTouched(true);
      haptics.warning();
      phoneRef.current?.focus();
      return;
    }
    save(profile.userId, {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      photo,
    });
    haptics.success();
    safeBack();
  }

  function handleReset() {
    useDialogStore.getState().show({
      title: t('account.profile.removeTitle'),
      message: t('account.profile.removeMsg'),
      confirmText: t('common.remove'),
      destructive: true,
      onConfirm: () => {
        reset();
        safeBack();
      },
    });
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader />

      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <PageTitle title={t('account.profile.title')} />
          <FadeInUpView index={0}>
            <SurfaceCard style={styles.avatarSection}>
              <View>
                <Monogram name={name || profile.name} photo={photo} size={80} />
                {busy && (
                  <View style={[styles.busyOverlay, { backgroundColor: colors.overlay }]}>
                    <ActivityIndicator color={spinnerColor} />
                  </View>
                )}
              </View>

              <View style={styles.photoActions}>
                <ActionButton
                  size="sm"
                  variant="secondary"
                  flex
                  icon="image"
                  label={t('account.profile.gallery')}
                  onPress={() => handlePick('gallery')}
                  style={styles.photoBtn}
                />
                <ActionButton
                  size="sm"
                  variant="secondary"
                  flex
                  icon="camera"
                  label={t('account.profile.camera')}
                  onPress={() => handlePick('camera')}
                  style={styles.photoBtn}
                />
              </View>
              {photo && (
                <ActionButton
                  size="sm"
                  variant="danger"
                  icon="trash"
                  label={t('common.remove')}
                  onPress={() => {
                    haptics.tap();
                    const previous = photo;
                    setPhoto(null);
                    photoUndo.current = showUndo(t('snackbar.photoRemoved'), () => {
                      photoUndo.current = null;
                      setPhoto((current) => current ?? previous);
                    });
                  }}
                />
              )}
            </SurfaceCard>
          </FadeInUpView>

          <FadeInUpView index={1}>
            <SurfaceCard padded style={styles.fields}>
              <TextField
                kind="name"
                label={t('account.profile.name')}
                value={name}
                onChangeText={setName}
                placeholder={t('account.profile.namePlaceholder')}
                returnKeyType="next"
              />
              <TextField
                kind="email"
                label={t('auth.email')}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                error={emailInvalid ? t('account.profile.emailInvalid') : undefined}
                returnKeyType="next"
              />
              <TextField
                ref={phoneRef}
                kind="phone"
                label={t('account.profile.phone')}
                value={phone}
                onChangeText={setPhone}
                onBlur={() => setPhoneTouched(true)}
                error={phoneErrorId ? t(phoneErrorId) : undefined}
                returnKeyType="done"
                onSubmitEditing={handleSave}
                placeholder={t('account.profile.phonePlaceholder')}
              />
            </SurfaceCard>
          </FadeInUpView>

          <FadeInUpView index={2} style={styles.actions}>
            <ActionButton label={t('common.save')} onPress={handleSave} disabled={!canSave} />
            {profile.hasCustom && (
              <ActionButton
                variant="danger"
                icon="trash"
                label={t('account.profile.removeLink')}
                onPress={handleReset}
              />
            )}
          </FadeInUpView>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xxl },
  avatarSection: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.card,
    marginTop: spacing.md,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: spacing.stackGap,
  },
  photoBtn: { minWidth: 0, paddingHorizontal: spacing.sm },
  fields: { gap: spacing.lg, marginTop: spacing.md },
  actions: { marginTop: spacing.section, gap: spacing.stackGap },
});
