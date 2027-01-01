import { AppState, AppStateStatus } from 'react-native';
import { useAppFlowStore } from './useAppFlowStore';

interface PollerOptions {
  intervalMs: number;
  refresh: () => void;
  onSignedOut: () => void;
}

export interface SignedInPoller {
  start: () => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
}

export function createSignedInPoller({ intervalMs, refresh, onSignedOut }: PollerOptions): SignedInPoller {
  let pollers = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let appStateSub: { remove: () => void } | null = null;
  let appActive = true;

  const canPoll = () => useAppFlowStore.getState().isSignedIn && appActive;

  const pause = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  const resume = () => {
    if (timer || pollers === 0 || !canPoll()) return;
    timer = setInterval(() => {
      if (canPoll()) refresh();
    }, intervalMs);
  };

  useAppFlowStore.subscribe((s, prev) => {
    if (s.isSignedIn === prev.isSignedIn) return;
    if (!s.isSignedIn) {
      pause();
      onSignedOut();
    } else {
      resume();
      if (pollers > 0) refresh();
    }
  });

  return {
    start: () => {
      pollers++;
      if (pollers === 1) {
        appActive = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
        appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
          appActive = state === 'active';
          if (appActive) {
            refresh();
            resume();
          } else {
            pause();
          }
        });
        if (canPoll()) refresh();
      }
      resume();
    },
    stop: () => {
      pollers = Math.max(0, pollers - 1);
      if (pollers === 0) {
        pause();
        appStateSub?.remove();
        appStateSub = null;
      }
    },
    pause,
    resume,
  };
}
