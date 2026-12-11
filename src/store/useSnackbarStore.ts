import { create } from 'zustand';
import { t } from '../i18n';
import { showActionError } from '../lib/saveError';

export const SNACKBAR_DURATION = 6000;

export interface SnackbarOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  onFinal?: () => void;
  duration?: number;
}

export interface SnackbarItem extends SnackbarOptions {
  id: number;
}

interface SnackbarState {
  current: SnackbarItem | null;
  show: (options: SnackbarOptions) => number;
  hide: (id?: number) => void;
  action: () => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;

function clearTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function finalize(item: SnackbarItem | null) {
  try {
    item?.onFinal?.();
  } catch (error) {
    console.warn('[snackbar] finalize failed', error);
  }
}

export const useSnackbarStore = create<SnackbarState>((set, get) => ({
  current: null,
  show: (options) => {
    clearTimer();
    const previous = get().current;
    const item: SnackbarItem = { ...options, id: nextId++ };
    set({ current: item });
    finalize(previous);
    timer = setTimeout(() => get().hide(item.id), options.duration ?? SNACKBAR_DURATION);
    return item.id;
  },
  hide: (id) => {
    const item = get().current;
    if (!item || (id !== undefined && item.id !== id)) return;
    clearTimer();
    set({ current: null });
    finalize(item);
  },
  action: () => {
    const item = get().current;
    if (!item) return;
    clearTimer();
    set({ current: null });
    if (!item.onAction) {
      finalize(item);
      return;
    }
    Promise.resolve()
      .then(item.onAction)
      .catch((error) => showActionError(t('snackbar.undoFailed'), error));
  },
}));

export function showUndo(message: string, onUndo: () => void | Promise<void>, onFinal?: () => void): number {
  return useSnackbarStore.getState().show({
    message,
    actionLabel: t('snackbar.undo'),
    onAction: onUndo,
    onFinal,
  });
}
