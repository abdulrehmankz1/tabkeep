import { create } from 'zustand';
import { listEntryRequests, SentRequest } from '../lib/entryRequest';
import { createSignedInPoller } from './signedInPoller';
import { useAppFlowStore } from './useAppFlowStore';

export const ENTRY_REQUEST_POLL_MS = 10_000;

interface EntryRequestsState {
  byEntryId: Record<string, SentRequest>;
  available: boolean;
  refresh: () => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  clear: () => void;
}

const EMPTY = { byEntryId: {}, available: false };

let inFlight: Promise<void> | null = null;
let rerun = false;
let generation = 0;

async function load(): Promise<void> {
  const gen = generation;
  const res = await listEntryRequests();
  if (gen !== generation) return;
  if (res.ok) {
    useEntryRequestsStore.setState({
      byEntryId: Object.fromEntries(res.data.map((request) => [request.entryId, request])),
      available: true,
    });
    poller.resume();
  } else if (res.error === 'unavailable') {
    useEntryRequestsStore.setState(EMPTY);
    poller.pause();
  }
}

async function loadUntilCurrent(): Promise<void> {
  const gen = generation;
  do {
    rerun = false;
    await load();
  } while (rerun && gen === generation);
}

export const useEntryRequestsStore = create<EntryRequestsState>((set, get) => ({
  ...EMPTY,
  refresh: () => {
    if (!useAppFlowStore.getState().isSignedIn) {
      get().clear();
      return Promise.resolve();
    }
    if (inFlight) {
      rerun = true;
      return inFlight;
    }
    const run = loadUntilCurrent().finally(() => {
      if (inFlight === run) inFlight = null;
    });
    inFlight = run;
    return run;
  },
  startPolling: () => poller.start(),
  stopPolling: () => poller.stop(),
  clear: () => {
    generation++;
    inFlight = null;
    rerun = false;
    set(EMPTY);
  },
}));

const poller = createSignedInPoller({
  intervalMs: ENTRY_REQUEST_POLL_MS,
  refresh: () => void useEntryRequestsStore.getState().refresh(),
  onSignedOut: () => useEntryRequestsStore.getState().clear(),
});
