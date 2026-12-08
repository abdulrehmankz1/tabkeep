import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../src/components/Avatar';
import { Icon, IconName } from '../src/components/icons';
import { haptics } from '../src/lib/haptics';
import { pickProfilePhoto, PhotoSource } from '../src/lib/profilePhoto';
import { useDialogStore } from '../src/store/useDialogStore';
import { useProfile, useProfileStore } from '../src/store/useProfileStore';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { borderWidth, fontFamily, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';
import { safeBack } from '../src/lib/navGuard';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Profile() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const profile = useProfile();
  const save = useProfileStore((s) => s.save);
  const reset = useProfileStore((s) => s.reset);

  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [photo, setPhoto] = useState<string | null>(profile.photo);
  const [busy, setBusy] = useState(false);

  const emailInvalid = email.trim().length > 0 && !EMAIL_PATTERN.test(email.trim());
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
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader
        title={t('account.profile.title')}
        right={
          <Pressable
            onPress={handleSave}
            disabled={!canSave}
            style={styles.saveBtn}
            accessibilityRole="button"
            accessibilityLabel={t('common.save')}
            accessibilityState={{ disabled: !canSave }}
          >
            <Text style={[styles.saveText, !canSave && styles.saveTextDisabled]}>{t('common.save')}</Text>
          </Pressable>
        }
      />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.avatarSection}>
            <View>
              <Avatar name={name || profile.name} photo={photo} size={104} />
              {busy && (
                <View style={styles.busyOverlay}>
                  <ActivityIndicator color={colors.surface} />
                </View>
              )}
            </View>

            <View style={styles.photoActions}>
              <PhotoButton icon="image" label={t('account.profile.gallery')} onPress={() => handlePick('gallery')} styles={styles} colors={colors} />
              <PhotoButton icon="camera" label={t('account.profile.camera')} onPress={() => handlePick('camera')} styles={styles} colors={colors} />
              {photo && (
                <PhotoButton
                  icon="trash"
                  label={t('common.remove')}
                  danger
                  onPress={() => {
                    haptics.tap();
                    setPhoto(null);
                  }}
                  styles={styles}
                  colors={colors}
                />
              )}
            </View>
          </View>

          <Field label={t('account.profile.name')} styles={styles}>
            <TextInput
              style={styles.input}
              accessibilityLabel={t('account.profile.name')}
              value={name}
              onChangeText={setName}
              placeholder={t('account.profile.namePlaceholder')}
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="words"
              maxLength={40}
              returnKeyType="next"
            />
          </Field>

          <Field label={t('auth.email')} styles={styles} error={emailInvalid ? t('account.profile.emailInvalid') : undefined}>
            <TextInput
              style={[styles.input, styles.inputMono, emailInvalid && styles.inputError]}
              accessibilityLabel={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
          </Field>

          <Field label={t('account.profile.phone')} styles={styles}>
            <TextInput
              style={[styles.input, styles.inputMono]}
              accessibilityLabel={t('account.profile.phone')}
              value={phone}
              onChangeText={setPhone}
              placeholder={t('account.profile.phonePlaceholder')}
              placeholderTextColor={colors.textTertiary}
              keyboardType="phone-pad"
              maxLength={20}
            />
          </Field>

          {profile.hasCustom && (
            <Pressable
              style={({ pressed }) => [styles.removeRow, pressed && styles.pressed]}
              onPress={handleReset}
              accessibilityRole="button"
            >
              <Icon name="trash" size={16} color={colors.moneyOut} />
              <Text style={styles.removeText}>{t('account.profile.removeLink')}</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof createStyles>;

function Field({
  label,
  error,
  children,
  styles,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  styles: Styles;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

function PhotoButton({
  icon,
  label,
  danger,
  onPress,
  styles,
  colors,
}: {
  icon: IconName;
  label: string;
  danger?: boolean;
  onPress: () => void;
  styles: Styles;
  colors: ThemeColors;
}) {
  const tint = danger ? colors.moneyOut : colors.textPrimary;
  return (
    <Pressable
      style={({ pressed }) => [styles.photoButton, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name={icon} size={16} color={tint} />
      <Text style={[styles.photoButtonText, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    saveBtn: {
      minHeight: minTouchTarget,
      minWidth: minTouchTarget,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveText: {
      color: colors.brand,
      fontSize: 16,
      fontFamily: fontFamily.bodySemiBold,
    },
    saveTextDisabled: {
      color: colors.textTertiary,
      opacity: 0.6,
    },
    content: {
      padding: spacing.md,
      paddingBottom: spacing.xxl,
    },
    avatarSection: {
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.lg,
      marginBottom: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    busyOverlay: {
      ...StyleSheet.absoluteFill,
      borderRadius: radius.full,
      backgroundColor: colors.overlay,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    photoButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md - 2,
      borderRadius: radius.full,
      backgroundColor: colors.paper,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    pressed: {
      backgroundColor: colors.raised,
    },
    photoButtonText: {
      fontSize: 14.5,
      fontFamily: fontFamily.bodyMedium,
    },
    field: {
      marginBottom: spacing.md,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    input: {
      minHeight: 48,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.body,
      paddingHorizontal: spacing.md - spacing.xs,
      paddingVertical: spacing.sm + 4,
    },
    inputMono: {
      fontFamily: fontFamily.body,
    },
    inputError: {
      borderColor: colors.moneyOut,
    },
    error: {
      ...textStyles.caption,
      color: colors.moneyOut,
      marginTop: spacing.xs,
      marginLeft: spacing.xs,
    },
    removeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: 48,
      marginTop: spacing.sm,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
    },
    removeText: {
      color: colors.moneyOut,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
  });
