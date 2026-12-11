import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { combinePageRows } from '../lib/batchCombine';
import * as Q from '../lib/batchQueue';
import { formatLogMonth, LogSheetDraft, newRowId } from '../lib/logSheet';
import { extraColumnsFor } from '../lib/logSheetColumns';
import { isAbortError, scanLogSheet } from '../lib/logSheetOcr';
import { getDefaultLogColumns } from './useLogColumnsStore';
import { useLogSheetsStore } from './useLogSheetsStore';

export const BATCH_SELECTION_LIMIT = 50;

interface BatchScanState extends Q.BatchQueue {
  running: boolean;
  hydrated: boolean;
  addImages: (uris: string[]) => number;
  start: () => void;
  pause: () => void;
  resume: () => void;
  autoResume: () => void;
  retry: (id: string) => void;
  retryAllFailed: () => void;
  remove: (id: string) => { item: Q.BatchItem; index: number } | null;
  restore: (item: Q.BatchItem, index: number) => void;
  discardFile: (item: Q.BatchItem) => void;
  clear: () => void;
  setCombine: (combine: boolean) => void;
}

const batchDir = () => new Directory(Paths.document, 'batch');
const sheetPhotoDir = () => new Directory(Paths.document, 'log-sheets');

function isBatchFile(uri: string): boolean {
  return uri.startsWith(batchDir().uri);
}

function deleteFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('[batch] delete failed', error);
  }
}

// Copies into app documents right away so OS cache cleanup can't lose a page before it is read.
function copyIntoBatch(id: string, uri: string): string {
  const dir = batchDir();
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `${id}.jpg`);
  new File(uri).copy(dest);
  return dest.uri;
}

// Copies the upright page photo to where saved sheets keep theirs, so clearing the batch never breaks a sheet.
function copyToSheetPhoto(id: string, uri: string): string {
  const dir = sheetPhotoDir();
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `${id}.jpg`);
  new File(uri).copy(dest, { overwrite: true });
  return dest.uri;
}

type SavedFn = (sheetId: string, photoUri: string, entries: number) => void;

// Builds the sheet to save: a new one per page, or the batch's combined sheet with this page merged in.
function sheetForPage(item: Q.BatchItem, draft: LogSheetDraft, photoUri: string, targetId: string | null): { sheet: LogSheetDraft; entries: number } {
  const monthLabel = draft.month ? formatLogMonth(draft.month) : null;
  if (targetId === null) {
    return { sheet: { ...draft, title: Q.batchSheetTitle(item.page, monthLabel), imageUri: photoUri }, entries: draft.rows.length };
  }
  const existing = targetId ? useLogSheetsStore.getState().sheets.find((s) => s.id === targetId) : undefined;
  if (!existing) {
    return { sheet: { ...draft, title: Q.combinedSheetTitle(monthLabel), imageUri: photoUri }, entries: draft.rows.length };
  }
  const merged = combinePageRows(existing.rows, draft.rows);
  const { id, title, month, columns, imageUri } = existing;
  return { sheet: { id, title, month: month ?? draft.month, columns, imageUri: imageUri ?? photoUri, rows: merged.rows }, entries: merged.added };
}

function saveScannedPage(item: Q.BatchItem, scanned: LogSheetDraft, q: Q.BatchQueue, onSaved: SavedFn) {
  const draft = { ...scanned, columns: scanned.columns ?? getDefaultLogColumns() };
  const upright = scanned.imageUri ?? item.uri;
  let photoUri = item.uri;
  try {
    photoUri = copyToSheetPhoto(item.id, upright);
  } catch (error) {
    console.warn('[batch] photo copy failed', error);
  }
  // '' means "combine, but no sheet yet": the first page creates it.
  const target = q.combine ? q.combinedSheetId ?? '' : null;
  const { sheet, entries } = sheetForPage(item, draft, photoUri, target);
  const sheetId = useLogSheetsStore.getState().saveSheet(sheet, { keepDraft: true });
  onSaved(sheetId, photoUri, entries);
  if (photoUri !== item.uri) deleteFile(item.uri);
  if (upright !== item.uri && upright !== photoUri) deleteFile(upright);
  return sheetId;
}

function waitForSheetsHydrated(timeoutMs = 10_000): Promise<void> {
  if (useLogSheetsStore.getState().hydrated) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, timeoutMs);
    const unsub = useLogSheetsStore.subscribe((s) => s.hydrated && done());
    function done() {
      clearTimeout(timer);
      unsub();
      resolve();
    }
  });
}

let generation = 0;
let loopGen: number | null = null;
let activeLoop: Promise<void> | null = null;
let inFlight: AbortController | null = null;

function abortInFlight() {
  inFlight?.abort();
  inFlight = null;
}

export const useBatchScanStore = create<BatchScanState>()(
  persist(
    (set, get) => {
      const apply = (fn: (q: Q.BatchQueue) => Q.BatchQueue) => set((s) => fn(s));

      async function loop(gen: number) {
        await waitForSheetsHydrated();
        while (gen === generation && !get().paused) {
          const item = Q.nextWaiting(get());
          if (!item) break;
          apply((q) => Q.startItem(q, item.id, Date.now()));
          const controller = new AbortController();
          inFlight = controller;
          let result: Q.BatchResult | 'cancelled';
          try {
            const scan = await scanLogSheet(
              item.uri,
              (text) => {
                if (gen === generation && !controller.signal.aborted) apply((q) => Q.setProgress(q, item.id, text));
              },
              { extraColumns: extraColumnsFor(getDefaultLogColumns()), signal: controller.signal },
            );
            if (gen !== generation) break;
            if (scan.ok) {
              const sheetId = saveScannedPage(item, scan.draft, get(), (id, uri, entries) =>
                apply((q) => Q.markSaved(q, item.id, id, uri, entries)),
              );
              result = { ok: true, sheetId, checkCount: scan.checkCount };
            } else if (controller.signal.aborted) {
              result = 'cancelled';
            } else {
              result = { ok: false, reason: scan.reason };
            }
          } catch (error) {
            if (controller.signal.aborted || isAbortError(error)) result = 'cancelled';
            else {
              console.warn('[batch] scan failed', error);
              result = { ok: false, reason: 'error' };
            }
          } finally {
            if (inFlight === controller) inFlight = null;
          }
          if (gen !== generation) break;
          const done = result;
          apply((q) => (done === 'cancelled' ? Q.cancelItem(q, item.id) : Q.finishItem(q, item.id, done, Date.now())));
        }
      }

      // One loop at a time: a new loop waits for a cancelled one to settle before scanning.
      function run() {
        if (loopGen === generation) return;
        const gen = generation;
        const previous = activeLoop;
        loopGen = gen;
        set({ running: true });
        activeLoop = (async () => {
          try {
            if (previous) await previous;
            await loop(gen);
          } finally {
            if (loopGen === gen) {
              activeLoop = null;
              loopGen = null;
              set({ running: false });
            }
          }
        })();
      }

      return {
        ...Q.emptyQueue(),
        running: false,
        hydrated: false,
        addImages: (uris) => {
          const entries: { id: string; uri: string }[] = [];
          for (const uri of uris) {
            const id = newRowId();
            try {
              entries.push({ id, uri: copyIntoBatch(id, uri) });
            } catch (error) {
              console.warn('[batch] copy failed', error);
            }
          }
          if (entries.length) apply((q) => Q.addItems(q, entries));
          run();
          return entries.length;
        },
        start: () => {
          if (!get().paused) run();
        },
        pause: () => {
          apply(Q.pauseQueue);
          abortInFlight();
        },
        autoResume: () => {
          if (Q.shouldAutoResume(get())) get().resume();
          else get().start();
        },
        resume: () => {
          apply(Q.resumeQueue);
          run();
        },
        retry: (id) => {
          apply((q) => Q.retryItem(q, id));
          get().start();
        },
        retryAllFailed: () => {
          apply(Q.retryAllFailed);
          get().start();
        },
        remove: (id) => {
          const index = get().items.findIndex((i) => i.id === id);
          const item = get().items[index];
          if (!item || item.status === 'reading') return null;
          apply((q) => Q.removeItem(q, id));
          return { item, index };
        },
        restore: (item, index) => {
          apply((q) => Q.restoreItem(q, item, index));
          if (item.status === 'waiting') get().start();
        },
        discardFile: (item) => {
          if (isBatchFile(item.uri) && !get().items.some((i) => i.id === item.id)) deleteFile(item.uri);
        },
        clear: () => {
          generation += 1;
          abortInFlight();
          for (const item of get().items) if (isBatchFile(item.uri)) deleteFile(item.uri);
          set({ ...Q.emptyQueue(), running: false });
        },
        setCombine: (combine) => apply((q) => Q.setCombine(q, combine)),
      };
    },
    {
      name: 'tabkeep-batch-scan',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: Q.persistedItems(s.items), paused: s.paused, pauseReason: s.pauseReason, durations: s.durations, transientStreak: s.transientStreak, combine: s.combine, combinedSheetId: s.combinedSheetId }),
      onRehydrateStorage: () => (state) => {
        useBatchScanStore.setState((s) => ({ ...Q.recoverQueue(s), hydrated: true }));
        if (state) useBatchScanStore.getState().start();
      },
    },
  ),
);

AppState.addEventListener('change', (status) => {
  if (status === 'active' && useBatchScanStore.getState().hydrated) useBatchScanStore.getState().autoResume();
});

export type PickResult = 'added' | 'cancelled' | 'denied' | 'error';

export async function pickBatchFromGallery(): Promise<{ result: PickResult; count: number }> {
  try {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: BATCH_SELECTION_LIMIT,
      quality: 1,
    });
    if (picked.canceled || picked.assets.length === 0) return { result: 'cancelled', count: 0 };
    const count = useBatchScanStore.getState().addImages(picked.assets.map((a) => a.uri));
    return { result: count > 0 ? 'added' : 'error', count };
  } catch (error) {
    console.warn('[batch] gallery pick failed', error);
    return { result: 'error', count: 0 };
  }
}
