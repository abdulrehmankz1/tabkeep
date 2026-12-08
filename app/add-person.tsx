import { Contact, ContactField } from 'expo-contacts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { KeyButton } from '../src/components/people/KeyButton';
import { LedgerAvatar } from '../src/components/people/ledger';
import { PressableScale } from '../src/components/people/PressableScale';
import { useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { showSaveError } from '../src/lib/saveError';
import { useDialogStore } from '../src/store/useDialogStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { safeBack } from '../src/lib/navGuard';

type Field = 'name' | 'phone' | null;

export default function AddPerson() {
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams<{ personId?: string }>();
  const personId = typeof params.personId === 'string' && params.personId ? params.personId : undefined;
  const isEdit = !!personId;
  const addPerson = usePeopleStore((s) => s.addPerson);
  const updatePerson = usePeopleStore((s) => s.updatePerson);
  const existing = usePeopleStore((s) => (personId ? s.people.find((p) => p.id === personId) : undefined));
  const missing = isEdit && (!existing || existing.deletedAt !== undefined);
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [focused, setFocused] = useState<Field>(null);
  const submittingRef = useRef(false);
  const canSave = !!name.trim();

  useEffect(() => {
    if (!missing) return;
    useDialogStore.getState().show({
      title: t('people.edit.title'),
      message: t('people.edit.notFound'),
      confirmText: t('common.ok'),
      onConfirm: () => safeBack(),
      onCancel: () => safeBack(),
    });
  }, [missing, t]);

  async function handleImportFromContacts() {
    try {
      const picked = await Contact.presentPicker();
      if (!picked) return;
      const details = await picked.getDetails([ContactField.FULL_NAME, ContactField.PHONES]);
      if (details.fullName) setName(details.fullName);
      if (details.phones && details.phones.length > 0) {
        setPhone(details.phones[0].number ?? '');
      }
    } catch (error) {
      console.error('[contacts] import failed', error);
    }
  }

  async function handleSave() {
    if (!name.trim() || submittingRef.current) return;
    submittingRef.current = true;
    try {
      if (isEdit && personId) {
        await updatePerson(personId, { name: name.trim(), phone: phone.trim() || undefined });
        haptics.success();
        safeBack();
        return;
      }
      const id = await addPerson(name.trim(), phone.trim() || undefined);
      haptics.success();
      router.replace(`/person/${id}`);
    } catch (error) {
      submittingRef.current = false;
      showSaveError('person', error);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable
        style={styles.overlayBackdrop}
        onPress={() => safeBack()}
        accessibilityRole="button"
        accessibilityLabel={t('people.sheet.close')}
      />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {isEdit ? t('people.edit.title') : t('people.add.title')}
          </Text>
          <PressableScale
            style={styles.close}
            onPress={() => safeBack()}
            accessibilityLabel={t('people.sheet.close')}
          >
            <Icon name="x" size={22} color={colors.textSecondary} />
          </PressableScale>
        </View>

        <View style={[styles.content, { paddingBottom: spacing.md + insets.bottom }]}>
          <View style={styles.preview}>
            <LedgerAvatar name={name || '?'} size={44} />
            <View style={styles.previewText}>
              <Text style={[styles.previewName, !canSave && styles.previewEmpty]} numberOfLines={1}>
                {canSave ? name.trim() : t('people.add.previewEmpty')}
              </Text>
              <Text style={styles.previewMeta} numberOfLines={1}>
                {phone.trim() || t('people.add.previewHint')}
              </Text>
            </View>
          </View>

          <Text style={styles.label}>{t('people.add.name')}</Text>
          <TextInput
            maxLength={60}
            value={name}
            onChangeText={setName}
            placeholder={t('people.add.namePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, focused === 'name' && styles.inputFocused]}
            onFocus={() => setFocused('name')}
            onBlur={() => setFocused(null)}
            accessibilityLabel={t('people.add.name')}
            autoCapitalize="words"
            returnKeyType="next"
          />
          <Text style={styles.label}>{t('people.add.phone')}</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder={t('people.add.phonePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            keyboardType="phone-pad"
            style={[styles.input, styles.inputMono, focused === 'phone' && styles.inputFocused]}
            onFocus={() => setFocused('phone')}
            onBlur={() => setFocused(null)}
            accessibilityLabel={t('people.add.phone')}
          />

          <PressableScale
            style={styles.importButton}
            scaleTo={0.98}
            onPress={() => {
              haptics.tap();
              handleImportFromContacts();
            }}
            accessibilityLabel={t('people.add.import')}
          >
            <Icon name="users" size={18} color={colors.brand} />
            <Text style={styles.importButtonText}>{t('people.add.import')}</Text>
          </PressableScale>

          <KeyButton
            style={styles.saveWrap}
            face={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
            edgeColor={colors.pressEdge}
            onPress={handleSave}
            disabled={!canSave}
            accessibilityLabel={isEdit ? t('people.edit.save') : t('people.add.save')}
          >
            <Text style={styles.saveButtonText}>{isEdit ? t('people.edit.save') : t('people.add.save')}</Text>
          </KeyButton>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayBackdrop: {
      ...StyleSheet.absoluteFill,
    },
    sheet: {
      backgroundColor: colors.paper,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderTopWidth: 1,
      borderColor: colors.rule,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.rule,
      alignSelf: 'center',
      marginTop: spacing.sm,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 52,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs + 2,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: spacing.md,
    },
    preview: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      padding: spacing.sm + 4,
      marginBottom: spacing.sm,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      borderRadius: radius.button,
    },
    previewText: {
      flex: 1,
      minWidth: 0,
    },
    previewName: {
      ...textStyles.title,
      color: colors.textPrimary,
    },
    previewEmpty: {
      color: colors.textTertiary,
    },
    previewMeta: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: 2,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginTop: spacing.sm + 4,
      marginBottom: spacing.xs + 2,
    },
    input: {
      height: 48,
      paddingHorizontal: spacing.sm + 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.rule,
      borderRadius: radius.button,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.body,
    },
    inputMono: {
      fontFamily: fontFamily.monoMedium,
    },
    inputFocused: {
      borderColor: colors.foil,
      borderWidth: 2,
      paddingHorizontal: spacing.sm + 3,
    },
    importButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      height: 48,
      marginTop: spacing.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      borderRadius: radius.button,
    },
    importButtonText: {
      color: colors.brand,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    saveWrap: {
      marginTop: spacing.sm + 4,
    },
    saveButton: {
      height: 52,
      backgroundColor: colors.brand,
    },
    saveButtonDisabled: {
      opacity: 0.4,
    },
    saveButtonText: {
      color: colors.onBrand,
      fontSize: 17,
      fontFamily: fontFamily.bodySemiBold,
    },
  });
