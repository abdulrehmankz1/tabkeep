import { Contact, ContactField } from 'expo-contacts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { FormField, GUTTER, PillButton, SurfaceCard } from '../src/components/people/kit';
import { ActionButton, ScreenHeader } from '../src/components/ui';
import { useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { safeBack } from '../src/lib/navGuard';
import { showSaveError } from '../src/lib/saveError';
import { useDialogStore } from '../src/store/useDialogStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { spacing, useTheme } from '../src/theme';

const PERSON_NAME_MAX = 60;

export default function AddPerson() {
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const params = useLocalSearchParams<{ personId?: string }>();
  const personId =
    typeof params.personId === 'string' && params.personId ? params.personId : undefined;
  const isEdit = !!personId;
  const addPerson = usePeopleStore((s) => s.addPerson);
  const updatePerson = usePeopleStore((s) => s.updatePerson);
  const existing = usePeopleStore((s) =>
    personId ? s.people.find((p) => p.id === personId) : undefined,
  );
  const missing = isEdit && (!existing || existing.deletedAt !== undefined);
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const phoneRef = useRef<TextInput>(null);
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
      if (details.fullName) setName(details.fullName.slice(0, PERSON_NAME_MAX));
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
    setSaving(true);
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
      setSaving(false);
      showSaveError('person', error);
    }
  }

  const saveLabel = isEdit ? t('people.edit.save') : t('people.add.save');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        backIcon="x"
        backLabel={t('people.sheet.close')}
        onBack={() => safeBack()}
        title={isEdit ? t('people.edit.title') : t('people.add.title')}
        titleRole="title"
      />
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeInUpView index={0}>
            <SurfaceCard style={styles.form}>
              <FormField
                kind="name"
                label={t('people.add.name')}
                value={name}
                onChangeText={setName}
                maxLength={PERSON_NAME_MAX}
                placeholder={t('people.add.namePlaceholder')}
                autoFocus={!isEdit}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => phoneRef.current?.focus()}
              />
              <FormField
                ref={phoneRef}
                kind="phone"
                label={t('people.add.phone')}
                value={phone}
                onChangeText={setPhone}
                placeholder={t('people.add.phonePlaceholder')}
                returnKeyType="done"
                onSubmitEditing={handleSave}
              />
            </SurfaceCard>
          </FadeInUpView>
          <FadeInUpView index={1} style={styles.import}>
            <PillButton
              size="sm"
              icon="contacts"
              label={t('people.add.import')}
              onPress={handleImportFromContacts}
            />
          </FadeInUpView>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: spacing.md + insets.bottom }]}>
          <ActionButton
            label={saveLabel}
            onPress={handleSave}
            disabled={!canSave}
            loading={saving}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: GUTTER,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  form: { padding: spacing.md, gap: spacing.md },
  import: { alignSelf: 'flex-start' },
  footer: { paddingHorizontal: GUTTER, paddingTop: spacing.sm },
});
