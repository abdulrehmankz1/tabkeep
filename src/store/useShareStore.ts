import { create } from 'zustand';
import { listMyShares, ShareInfo } from '../lib/shareLink';
import { createSignedInPoller } from './signedInPoller';
import { useAppFlowStore } from './useAppFlowStore';

export const SHARE_POLL_MS = 10_000;

interface ShareState {
  shares: Record<string, ShareInfo>;
  refresh: () => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  clear: () => void;
}

let inFlight = false;
let generation = 0;

export const useShareStore = create<ShareState>((set) => ({
  shares: {},
  refresh: async () => {
    if (inFlight) return;
    if (!useAppFlowStore.getState().isSignedIn) {
      generation++;
      inFlight = false;
      set({ shares: {} });
      return;
    }
    inFlight = true;
    const gen = generation;
    try {
      const res = await listMyShares();
      if (!res.ok || gen !== generation || !useAppFlowStore.getState().isSignedIn) return;
      const next: Record<string, ShareInfo> = {};
      for (const s of res.data) if (s.active) next[s.personId] = s;
      set({ shares: next });
    } catch {
      // network errors are silent
    } finally {
      if (gen === generation) inFlight = false;
    }
  },
  startPolling: () => poller.start(),
  stopPolling: () => poller.stop(),
  clear: () => {
    generation++;
    inFlight = false;
    set({ shares: {} });
  },
}));

const poller = createSignedInPoller({
  intervalMs: SHARE_POLL_MS,
  refresh: () => void useShareStore.getState().refresh(),
  onSignedOut: () => useShareStore.getState().clear(),
});
