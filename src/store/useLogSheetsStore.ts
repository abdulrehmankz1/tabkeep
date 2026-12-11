import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  deleteLogSheet,
  fetchAllLogSheets,
  insertMissingLogSheets,
  upsertLogSheet,
} from '../db/repositories/logSheets';
import { LogSheet, LogSheetDraft, newRowId } from '../lib/logSheet';
import { deleteLogSheetPhoto, isPersistedPhoto, persistLogSheetPhoto } from '../lib/logSheetPhotos';
import { t } from '../i18n';
import { useDialogStore } from './useDialogStore';
import { showUndo } from './useSnackbarStore';

export const LEGACY_STORAGE_KEY = 'tabkeep-log-sheets';

interface LogSheetsState {
  sheets: LogSheet[];
  draft: LogSheetDraft | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setDraft: (draft: LogSheetDraft | null) => void;
  /** keepDraft: save without clearing the draft being edited elsewhere. */
  saveSheet: (draft: LogSheetDraft, opts?: { keepDraft?: boolean }) => string;
  deleteSheet: (id: string, opts?: { keepPhoto?: boolean }) => void;
  restoreSheet: (sheet: LogSheet, index?: number) => void;
  /** Result of the latest "add more from photo" scan, consumed by the review screen. */
  lastAppend: AppendNotice | null;
  setLastAppend: (notice: AppendNotice | null) => void;
}

export interface AppendNotice {
  firstRowId: string | null;
  added: number;
  duplicates: number;
}

// Serializes DB writes so a quick save→delete (or two saves) land in order.
let writeQueue: Promise<void> = Promise.resolve();
let pendingWrites = 0;
let needsResync = false;

const SAVE_ERROR = { title: "Couldn't save log sheet", message: 'Your changes could not be stored. Please try again.' };
const DELETE_ERROR = { title: "Couldn't delete log sheet", message: 'The log sheet could not be deleted. Please try again.' };

function showWriteError(error: { title: string; message: string }) {
  useDialogStore.getState().show({ ...error, confirmText: 'OK', onConfirm: () => {} });
}

// After a failed write, reload from the DB once the queue drains so the UI matches what's stored.
async function resyncFromDb(): Promise<void> {
  try {
    const sheets = await fetchAllLogSheets();
    if (pendingWrites > 0) return;
    needsResync = false;
    useLogSheetsStore.setState({ sheets });
  } catch (error) {
    console.warn('[log-sheets] resync failed', error);
  }
}

function enqueue(task: () => Promise<void>, errorDialog: typeof SAVE_ERROR): Promise<void> {
  pendingWrites += 1;
  writeQueue = writeQueue
    .then(task)
    .catch((error) => {
      console.warn('[log-sheets] write failed', error);
      needsResync = true;
      showWriteError(errorDialog);
    })
    .finally(() => {
      pendingWrites -= 1;
      if (pendingWrites === 0 && needsResync) return resyncFromDb();
    });
  return writeQueue;
}

export async function flushLogSheetWrites(): Promise<void> {
  let tail: Promise<void>;
  do {
    tail = writeQueue;
    await tail;
  } while (tail !== writeQueue);
}

function tryPersistPhoto(sheet: LogSheet): LogSheet {
  if (!sheet.imageUri || isPersistedPhoto(sheet.imageUri)) return sheet;
  try {
    return { ...sheet, imageUri: persistLogSheetPhoto(sheet.id, sheet.imageUri) };
  } catch (error) {
    console.warn('[log-sheets] photo copy failed', error);
    return sheet;
  }
}

async function readLegacySheets(): Promise<LogSheet[] | null> {
  const raw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
  if (raw === null) return null;
  const sheets = JSON.parse(raw)?.state?.sheets;
  return Array.isArray(sheets) ? sheets : [];
}

export const useLogSheetsStore = create<LogSheetsState>((set, get) => ({
  sheets: [],
  draft: null,
  hydrated: false,
  hydrate: async () => {
    try {
      const legacy = await readLegacySheets();
      if (legacy) {
        await insertMissingLogSheets(legacy.map(tryPersistPhoto));
        await AsyncStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch (error) {
      console.warn('[log-sheets] legacy import failed', error);
    }
    // Always mark hydrated so flows waiting on it (batch scan) can't hang; keep current sheets on error.
    let sheets = get().sheets;
    try {
      sheets = await fetchAllLogSheets();
    } catch (error) {
      console.warn('[log-sheets] hydrate failed', error);
    } finally {
      set({ sheets, hydrated: true });
    }
  },
  setDraft: (draft) => set({ draft }),
  lastAppend: null,
  setLastAppend: (lastAppend) => set({ lastAppend }),
  saveSheet: (draft, opts) => {
    const now = Date.now();
    const existing = draft.id ? get().sheets.find((s) => s.id === draft.id) : undefined;
    const sheet: LogSheet = {
      ...draft,
      id: existing?.id ?? newRowId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    set((state) => ({
      sheets: existing ? state.sheets.map((s) => (s.id === sheet.id ? sheet : s)) : [sheet, ...state.sheets],
      draft: opts?.keepDraft ? state.draft : null,
    }));

    enqueue(async () => {
      const current = get().sheets.find((s) => s.id === sheet.id);
      if (!current) return;
      const durable = tryPersistPhoto(current);
      if (durable.imageUri !== current.imageUri) {
        set((state) => ({ sheets: state.sheets.map((s) => (s === current ? durable : s)) }));
      }
      await upsertLogSheet(durable);
    }, SAVE_ERROR);
    return sheet.id;
  },
  deleteSheet: (id, opts) => {
    set((state) => ({ sheets: state.sheets.filter((s) => s.id !== id) }));
    enqueue(async () => {
      await deleteLogSheet(id);
      if (!opts?.keepPhoto) removeSheetPhoto(id);
    }, DELETE_ERROR);
  },
  restoreSheet: (sheet, index = 0) => {
    if (get().sheets.some((s) => s.id === sheet.id)) return;
    set((state) => {
      const sheets = [...state.sheets];
      sheets.splice(Math.max(0, Math.min(index, sheets.length)), 0, sheet);
      return { sheets };
    });
    enqueue(() => upsertLogSheet(sheet), SAVE_ERROR);
  },
}));

function removeSheetPhoto(id: string) {
  try {
    deleteLogSheetPhoto(id);
  } catch (error) {
    console.warn('[log-sheets] photo delete failed', error);
  }
}

export function deleteSheetWithUndo(id: string) {
  const state = useLogSheetsStore.getState();
  const index = state.sheets.findIndex((s) => s.id === id);
  if (index < 0) return;
  const sheet = state.sheets[index];
  state.deleteSheet(id, { keepPhoto: true });
  showUndo(
    t('snackbar.logSheetDeleted'),
    () => useLogSheetsStore.getState().restoreSheet(sheet, index),
    () => {
      if (!useLogSheetsStore.getState().sheets.some((s) => s.id === id)) removeSheetPhoto(id);
    },
  );
}
