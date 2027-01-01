import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IncomingPersonSheet } from '../src/components/people/IncomingPersonSheet';
import { IncomingRequestView } from '../src/components/people/IncomingRequestView';
import { useIncomingRequest } from '../src/components/people/useIncomingRequest';
import { ScreenHeader } from '../src/components/ui';
import { useT } from '../src/i18n';
import { canAddRequest } from '../src/lib/entryRequest';
import { haptics } from '../src/lib/haptics';
import { safeBack, safeReplace } from '../src/lib/navGuard';
import { useDialogStore } from '../src/store/useDialogStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { spacing, useTheme } from '../src/theme';

function close() {
  if (router.canGoBack()) safeBack();
  else safeReplace('/people');
}

function EntryRequestContent({ token }: { token: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const people = usePeopleStore((s) => s.people);
  const { state, savedPerson, busy, reload, reject, accept } = useIncomingRequest(token);
  const [choosing, setChoosing] = useState(false);
  const request = state.kind === 'ready' ? state.request : null;
  const canChoose = !!request && (request.status === 'pending' || canAddRequest(request));

  function confirmReject() {
    useDialogStore.getState().show({
      title: t('requests.rejectTitle'),
      message: t('requests.rejectConfirm', {
        name: request?.ownerName ?? t('requests.unknownName'),
      }),
      confirmText: t('requests.reject'),
      destructive: true,
      onConfirm: () => void reject(),
    });
  }

  function choosePerson() {
    haptics.tap();
    setChoosing(true);
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <IncomingRequestView
          state={state}
          busy={busy}
          savedPersonName={savedPerson?.name}
          onRetry={reload}
          onAccept={choosePerson}
          onReject={confirmReject}
          onFinish={() => safeReplace(savedPerson ? `/person/${savedPerson.id}` : '/people')}
        />
      </ScrollView>
      <IncomingPersonSheet
        visible={choosing && canChoose}
        people={people}
        ownerName={request?.ownerName ?? null}
        busy={busy}
        onConfirm={(choice) => void accept(choice)}
        onClose={() => setChoosing(false)}
      />
    </>
  );
}

export default function EntryRequestScreen() {
  const t = useT();
  const colors = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader title={t('requests.title')} onBack={close} />
      <EntryRequestContent key={token} token={token} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
});
