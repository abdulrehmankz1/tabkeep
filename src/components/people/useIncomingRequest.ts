import { useEffect, useRef, useState } from 'react';
import type { MockPerson } from '../../data/mockPeople';
import { useT } from '../../i18n';
import {
  canAddRequest,
  getIncomingRequest,
  IncomingRequest,
  IncomingRequestResult,
  isClosedStatus,
  mirrorSnapshot,
  respondToRequest,
} from '../../lib/entryRequest';
import { haptics } from '../../lib/haptics';
import { showActionError } from '../../lib/saveError';
import { useDialogStore } from '../../store/useDialogStore';
import { usePeopleStore } from '../../store/usePeopleStore';
import { findIncomingEntryHolder, PersonChoice } from './incomingPerson';

type LoadError = Extract<IncomingRequestResult, { ok: false }>['error'];

export type IncomingRequestState =
  | { kind: 'loading' }
  | { kind: 'error'; error: LoadError }
  | { kind: 'ready'; request: IncomingRequest }
  | { kind: 'saved'; request: IncomingRequest; result: 'added' | 'alreadyAdded' };

export interface IncomingRequestController {
  state: IncomingRequestState;
  savedPerson: MockPerson | undefined;
  busy: boolean;
  reload: () => void;
  reject: () => Promise<void>;
  accept: (choice: PersonChoice) => Promise<void>;
}

function stateFrom(result: IncomingRequestResult): IncomingRequestState {
  if (!result.ok) return { kind: 'error', error: result.error };
  const { status } = result.data;
  return isClosedStatus(status)
    ? { kind: 'error', error: status }
    : { kind: 'ready', request: result.data };
}

export function useIncomingRequest(token: string): IncomingRequestController {
  const t = useT();
  const [loaded, setState] = useState<IncomingRequestState>({ kind: 'loading' });
  const people = usePeopleStore((s) => s.people);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const createdPersonRef = useRef<{ name: string; personId: string } | null>(null);

  useEffect(() => {
    let active = true;
    getIncomingRequest(token).then((result) => {
      if (active) setState(stateFrom(result));
    });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  function reload() {
    setState({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }

  const holder =
    loaded.kind === 'ready' || loaded.kind === 'saved'
      ? findIncomingEntryHolder(people, loaded.request.requestId)
      : undefined;
  const state: IncomingRequestState =
    loaded.kind === 'ready' && holder && !busy
      ? { kind: 'saved', request: loaded.request, result: 'alreadyAdded' }
      : loaded;
  const savedPerson = holder?.deletedAt === undefined ? holder : undefined;

  async function exclusive(task: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function showFailure(titleKey: string) {
    useDialogStore.getState().show({
      title: t(titleKey),
      message: t('requests.tryAgain'),
      confirmText: t('common.gotIt'),
      onConfirm: () => undefined,
    });
  }

  async function recheck(accepted: IncomingRequest): Promise<IncomingRequest | null> {
    const result = await getIncomingRequest(token);
    if (!result.ok) {
      if (result.error === 'failed' || result.error === 'unavailable') showFailure('requests.addFailed');
      else setState(stateFrom(result));
      return null;
    }
    const { replaced, replacementPending } = result.data;
    const request = { ...accepted, replaced, replacementPending };
    setState({ kind: 'ready', request });
    return request;
  }

  async function answer(accept: boolean): Promise<IncomingRequest | null> {
    const result = await respondToRequest(token, accept);
    if (!result.ok && result.error === 'failed') {
      showFailure('requests.answerFailed');
      return null;
    }
    setState(stateFrom(result));
    return result.ok ? result.data : null;
  }

  async function resolvePerson(choice: PersonChoice): Promise<string> {
    if (choice.kind === 'existing') return choice.personId;
    const name = choice.name.trim();
    const created = createdPersonRef.current;
    if (created?.name === name) return created.personId;
    const personId = await usePeopleStore.getState().addPerson(name);
    createdPersonRef.current = { name, personId };
    return personId;
  }

  async function discardUnusedPerson() {
    const created = createdPersonRef.current;
    createdPersonRef.current = null;
    if (!created) return;
    const { people: current, permanentlyDelete } = usePeopleStore.getState();
    const person = current.find((p) => p.id === created.personId);
    if (!person || person.entries.length > 0) return;
    await permanentlyDelete(created.personId).catch((error) =>
      console.warn('[requests] removing unused person failed', error),
    );
  }

  async function addToLedger(request: IncomingRequest, choice: PersonChoice) {
    try {
      const personId = await resolvePerson(choice);
      const result = await usePeopleStore
        .getState()
        .acceptIncomingEntry(personId, request.requestId, mirrorSnapshot(request.snapshot));
      await discardUnusedPerson();
      haptics.success();
      setState({ kind: 'saved', request, result });
    } catch (error) {
      showActionError(t('requests.addFailed'), error);
    }
  }

  const reject = () =>
    exclusive(async () => {
      await answer(false);
    });

  const accept = (choice: PersonChoice) =>
    exclusive(async () => {
      if (loaded.kind !== 'ready') return;
      const { request: shown } = loaded;
      const request = shown.status === 'accepted' ? await recheck(shown) : await answer(true);
      if (request && canAddRequest(request)) await addToLedger(request, choice);
    });

  return { state, savedPerson, busy, reload, reject, accept };
}
