import { create } from 'zustand';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface SyncState {
  status: SyncStatus;
  lastSyncedAt: number | null;
  lastError: string | null;
  pendingChanges: boolean;
  setStatus: (status: SyncStatus, error?: string | null) => void;
  markSynced: (at: number) => void;
  setPending: (pending: boolean) => void;
  reset: () => void;
}

const initial = {
  status: 'idle' as SyncStatus,
  lastSyncedAt: null as number | null,
  lastError: null as string | null,
  pendingChanges: false,
};

export const useSyncStore = create<SyncState>((set) => ({
  ...initial,
  setStatus: (status, error = null) => set({ status, lastError: status === 'error' ? error : null }),
  markSynced: (at) => set({ status: 'synced', lastSyncedAt: at, lastError: null, pendingChanges: false }),
  setPending: (pendingChanges) => set({ pendingChanges }),
  reset: () => set({ ...initial }),
}));
