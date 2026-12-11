import { AppState, AppStateStatus } from 'react-native';
import { create } from 'zustand';
import { listMyShares, ShareInfo } from '../lib/shareLink';
import { useAppFlowStore } from './useAppFlowStore';

export const SHARE_POLL_MS = 10_000;

interface ShareState {
  shares: Record<string, ShareInfo>;
  refresh: () => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  clear: () => void;
}

let pollers = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let appStateSub: { remove: () => void } | null = null;
let appActive = true;
let inFlight = false;
let generation = 0;

function canPoll(): boolean {
  return useAppFlowStore.getState().isSignedIn && appActive;
}

function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function startTimer() {
  if (timer || pollers === 0 || !canPoll()) return;
  timer = setInterval(() => {
    if (canPoll()) void useShareStore.getState().refresh();
  }, SHARE_POLL_MS);
}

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
  startPolling: () => {
    pollers++;
    if (pollers === 1) {
      appActive = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
      appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
        appActive = state === 'active';
        if (appActive) {
          void useShareStore.getState().refresh();
          startTimer();
        } else {
          stopTimer();
        }
      });
      if (canPoll()) void useShareStore.getState().refresh();
    }
    startTimer();
  },
  stopPolling: () => {
    pollers = Math.max(0, pollers - 1);
    if (pollers === 0) {
      stopTimer();
      appStateSub?.remove();
      appStateSub = null;
    }
  },
  clear: () => {
    generation++;
      inFlight = false;
    set({ shares: {} });
  },
}));

useAppFlowStore.subscribe((s, prev) => {
  if (s.isSignedIn === prev.isSignedIn) return;
  if (!s.isSignedIn) {
    stopTimer();
    useShareStore.getState().clear();
  } else {
    startTimer();
    if (pollers > 0) void useShareStore.getState().refresh();
  }
});
