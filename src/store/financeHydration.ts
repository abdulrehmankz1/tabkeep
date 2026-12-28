import { useAccountsStore } from './useAccountsStore';
import { useGoalsStore } from './useGoalsStore';
import { useIncomeStore } from './useIncomeStore';
import { useSyncStore } from './useSyncStore';

let running: Promise<void> | null = null;
let queued: Promise<void> | null = null;

export function hydrateFinance(): Promise<void> {
  if (running) {
    queued ??= running.then(() => {
      queued = null;
      return hydrateFinance();
    });
    return queued;
  }
  running = (async () => {
    await useAccountsStore.getState().hydrate();
    await Promise.all([useIncomeStore.getState().hydrate(), useGoalsStore.getState().hydrate()]);
  })()
    .catch((error) => console.warn('[finance] hydrate failed', error))
    .finally(() => {
      running = null;
    });
  return running;
}

let watching = false;

export function watchFinanceSync(): () => void {
  if (watching) return () => {};
  watching = true;
  const unsubscribe = useSyncStore.subscribe((state, previous) => {
    if (state.lastSyncedAt !== null && state.lastSyncedAt !== previous.lastSyncedAt)
      void hydrateFinance();
  });
  return () => {
    watching = false;
    unsubscribe();
  };
}
