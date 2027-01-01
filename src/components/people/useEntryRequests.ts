import { useEffect, useRef, useState } from 'react';
import type { PersonEntry } from '../../data/mockPeople';
import { useT } from '../../i18n';
import {
  buildRequestMessage,
  buildRequestUrl,
  cancelEntryRequest,
  createEntryRequest,
  SentRequest,
} from '../../lib/entryRequest';
import { haptics } from '../../lib/haptics';
import { isIncomingEntryId } from '../../lib/incomingEntryId';
import { ensureUploaded } from '../../lib/sync/ensureUploaded';
import { openWhatsApp } from '../../lib/whatsapp';
import { useDialogStore } from '../../store/useDialogStore';
import { useEntryRequestsStore } from '../../store/useEntryRequestsStore';
import { usePeopleStore } from '../../store/usePeopleStore';
import { useProfileStore } from '../../store/useProfileStore';
import type { EntryActionOption } from './entryActions';
import { canSendRequest, EntryRequestState, entryRequestState } from './entryRequestState';

const SEND_BODY: Record<Exclude<EntryRequestState, 'accepted'>, string> = {
  pending: 'requests.pendingBody',
  rejected: 'requests.rejectedBody',
  expired: 'requests.expiredBody',
  stale: 'requests.staleBody',
};

function sendBodyKey(state: EntryRequestState | null, request: SentRequest | undefined): string {
  if (!state || state === 'accepted') return 'requests.sendBody';
  if (state === 'stale' && request?.status === 'accepted') return 'requests.staleAcceptedBody';
  if (state === 'stale' && request?.status === 'pending') return 'requests.stalePendingBody';
  return SEND_BODY[state];
}

export interface EntryRequests {
  stateFor: (entry: PersonEntry) => EntryRequestState | null;
  labelFor: (entry: PersonEntry) => string;
  badgeFor: (entry: PersonEntry) => string;
  optionsFor: (entry: PersonEntry, onDone: () => void) => EntryActionOption[];
}

export function useEntryRequests(personId: string): EntryRequests {
  const t = useT();
  const available = useEntryRequestsStore((s) => s.available);
  const byEntryId = useEntryRequestsStore((s) => s.byEntryId);
  const person = usePeopleStore((s) => s.people.find((p) => p.id === personId));
  const ownerName = useProfileStore((s) => s.name);
  const [working, setWorking] = useState(false);
  const busyRef = useRef(false);
  const name = person?.name ?? '';

  useEffect(() => {
    useEntryRequestsStore.getState().startPolling();
    return () => useEntryRequestsStore.getState().stopPolling();
  }, []);

  const stateFor = (entry: PersonEntry) =>
    available ? entryRequestState(byEntryId[entry.id], entry) : null;

  function textFor(entry: PersonEntry, group: 'state' | 'badge'): string {
    const state = stateFor(entry);
    return state ? t(`requests.${group}.${state}`, { name }) : '';
  }
  const labelFor = (entry: PersonEntry) => textFor(entry, 'state');
  const badgeFor = (entry: PersonEntry) => textFor(entry, 'badge');

  function showFailure(titleKey: string, bodyKey = 'requests.tryAgain') {
    useDialogStore.getState().show({
      title: t(titleKey),
      message: t(bodyKey),
      confirmText: t('common.gotIt'),
      onConfirm: () => undefined,
    });
  }

  async function run(titleKey: string, onDone: () => void, task: () => Promise<string | null>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setWorking(true);
    haptics.tap();
    let failure: string | null;
    try {
      failure = await task();
    } catch {
      failure = 'requests.tryAgain';
    } finally {
      busyRef.current = false;
      setWorking(false);
    }
    onDone();
    if (failure) showFailure(titleKey, failure);
  }

  async function createToken(
    entry: PersonEntry,
  ): Promise<{ token?: string; failure: string | null }> {
    if (!(await ensureUploaded())) return { failure: 'requests.syncFailed' };
    const res = await createEntryRequest(entry.id);
    void useEntryRequestsStore.getState().refresh();
    if (res.ok) return { token: res.data.token, failure: null };
    if (res.error === 'unavailable') return { failure: null };
    return { failure: res.error === 'limited' ? 'requests.limited' : 'requests.tryAgain' };
  }

  const send = (entry: PersonEntry, onDone: () => void) =>
    run('requests.sendFailed', onDone, async () => {
      const pending = stateFor(entry) === 'pending' ? byEntryId[entry.id].token : undefined;
      const { token, failure } = pending
        ? { token: pending, failure: null }
        : await createToken(entry);
      if (token) {
        await openWhatsApp(
          person?.phone,
          buildRequestMessage(ownerName, name, buildRequestUrl(token)),
        );
      }
      return failure;
    });

  const cancel = (entry: PersonEntry, onDone: () => void) =>
    run('requests.cancelFailed', onDone, async () => {
      const res = await cancelEntryRequest(entry.id);
      await useEntryRequestsStore.getState().refresh();
      return res.ok || res.error === 'unavailable' ? null : 'requests.tryAgain';
    });

  function optionsFor(entry: PersonEntry, onDone: () => void): EntryActionOption[] {
    if (!available || !person || isIncomingEntryId(entry.id)) return [];
    const state = stateFor(entry);
    const options: EntryActionOption[] = [];
    if (canSendRequest(state)) {
      const bodyKey = sendBodyKey(state, byEntryId[entry.id]);
      options.push({
        key: 'request',
        icon: 'whatsapp',
        title: t(state ? 'requests.sendAgain' : 'requests.send', { name }),
        body: working ? t('requests.working') : t(bodyKey, { name }),
        destructive: false,
        disabled: working,
        onPress: () => void send(entry, onDone),
      });
    }
    if (byEntryId[entry.id]?.status === 'pending') {
      options.push({
        key: 'requestCancel',
        icon: 'x',
        title: t('requests.cancel'),
        body: t('requests.cancelBody', { name }),
        destructive: false,
        disabled: working,
        onPress: () => void cancel(entry, onDone),
      });
    }
    return options;
  }

  return { stateFor, labelFor, badgeFor, optionsFor };
}
