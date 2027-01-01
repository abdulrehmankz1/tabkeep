import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { canAddRequest, IncomingRequest, isClosedStatus } from '../../lib/entryRequest';
import { spacing, useTheme } from '../../theme';
import { EmptyState } from '../EmptyState';
import { ErrorState } from '../ErrorState';
import { ActionButton } from '../ui/ActionButton';
import { AppText } from '../ui/AppText';
import { IncomingRequestCard } from './IncomingRequestCard';
import type { IncomingRequestState } from './useIncomingRequest';

interface IncomingRequestViewProps {
  state: IncomingRequestState;
  busy: boolean;
  savedPersonName?: string;
  onRetry: () => void;
  onAccept: () => void;
  onReject: () => void;
  onFinish: () => void;
}

function Notice({ text }: { text: string }) {
  return (
    <AppText variant="bodyMedium" align="center" accessibilityLiveRegion="polite">
      {text}
    </AppText>
  );
}

function newerKey(request: IncomingRequest, saved: boolean): string | null {
  if (request.replaced) return saved ? 'requests.replacedAdded' : 'requests.replaced';
  return request.replacementPending ? 'requests.replacementPending' : null;
}

function NewerNotice({ request, saved = false }: { request: IncomingRequest; saved?: boolean }) {
  const t = useT();
  const key = newerKey(request, saved);
  if (!key) return null;
  return (
    <AppText tone="secondary" align="center">
      {t(key)}
    </AppText>
  );
}

function RequestActions({
  request,
  busy,
  onAccept,
  onReject,
}: Pick<IncomingRequestViewProps, 'busy' | 'onAccept' | 'onReject'> & {
  request: IncomingRequest;
}) {
  const t = useT();
  if (request.isOwner) {
    return (
      <View style={styles.block}>
        <AppText variant="bodyStrong" align="center">
          {t('requests.ownTitle')}
        </AppText>
        <AppText tone="secondary" align="center">
          {t('requests.ownBody')}
        </AppText>
      </View>
    );
  }
  const replacesNotice = request.replacesAccepted && (
    <AppText tone="secondary" align="center">
      {t('requests.replacesAccepted')}
    </AppText>
  );
  if (request.status === 'pending') {
    return (
      <View style={styles.block}>
        {replacesNotice}
        <ActionButton
          label={t('requests.accept')}
          icon="check"
          onPress={onAccept}
          loading={busy}
          testID="request-accept"
        />
        <ActionButton
          label={t('requests.reject')}
          variant="secondary"
          onPress={onReject}
          disabled={busy}
          testID="request-reject"
        />
      </View>
    );
  }
  const canAdd = canAddRequest(request);
  const statusKey = request.status === 'accepted' && !canAdd ? 'acceptedOnly' : request.status;
  return (
    <View style={styles.block}>
      <Notice text={t(`requests.${statusKey}`)} />
      <NewerNotice request={request} />
      {canAdd && replacesNotice}
      {canAdd && (
        <ActionButton
          label={t('requests.add')}
          onPress={onAccept}
          loading={busy}
          testID="request-add"
        />
      )}
    </View>
  );
}

export function IncomingRequestView({
  state,
  busy,
  savedPersonName,
  onRetry,
  onAccept,
  onReject,
  onFinish,
}: IncomingRequestViewProps) {
  const t = useT();
  const colors = useTheme();
  if (state.kind === 'loading') {
    return (
      <ActivityIndicator
        size="large"
        color={colors.textPrimary}
        accessibilityLabel={t('requests.loading')}
        style={styles.loading}
      />
    );
  }
  if (state.kind === 'error') {
    if (state.error === 'failed') {
      return (
        <ErrorState
          title={t('requests.loadFailedTitle')}
          body={t('requests.tryAgain')}
          onRetry={onRetry}
        />
      );
    }
    if (isClosedStatus(state.error)) {
      return (
        <View style={styles.closed}>
          <Notice text={t(`requests.${state.error}`)} />
        </View>
      );
    }
    return (
      <EmptyState
        icon="link"
        title={t(`requests.${state.error}Title`)}
        body={t(`requests.${state.error}Body`)}
      />
    );
  }
  return (
    <View style={styles.content}>
      <IncomingRequestCard request={state.request} />
      {state.kind === 'saved' ? (
        <View style={styles.block}>
          <Notice text={t(state.result === 'added' ? 'requests.added' : 'requests.alreadyAdded')} />
          <NewerNotice request={state.request} saved />
          <ActionButton
            label={
              savedPersonName
                ? t('requests.viewPerson', { name: savedPersonName })
                : t('requests.viewPeople')
            }
            onPress={onFinish}
            testID="request-finish"
          />
        </View>
      ) : (
        <RequestActions
          request={state.request}
          busy={busy}
          onAccept={onAccept}
          onReject={onReject}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  closed: { marginTop: spacing.xl },
  content: { gap: spacing.lg },
  block: { gap: spacing.stackGap },
});
