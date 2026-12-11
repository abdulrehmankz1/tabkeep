export type BatchStatus = 'waiting' | 'reading' | 'done' | 'check' | 'failed';

export interface BatchItem {
  id: string;
  uri: string;
  page: number;
  status: BatchStatus;
  sheetId?: string;
  checkCount?: number;
  /** Rows this page added to the sheet. */
  entries?: number;
  error?: string;
  progressText?: string;
  startedAt?: number;
}

export interface BatchQueue {
  items: BatchItem[];
  paused: boolean;
  pauseReason?: string;
  durations: number[];
  transientStreak: number;
  /** All pages land in one sheet instead of one sheet per page. */
  combine: boolean;
  combinedSheetId?: string;
}

export type BatchResult =
  | { ok: true; sheetId: string; checkCount: number }
  | { ok: false; reason: string };

// Free-tier output limit allows about one page per minute.
export const DEFAULT_PAGE_MS = 65_000;
const DURATION_WINDOW = 6;
const TRANSIENT_PAUSE_AFTER = 2;
const TRANSIENT_REASONS = new Set(['offline', 'ai-busy']);

export const emptyQueue = (combine = true): BatchQueue => ({ items: [], paused: false, durations: [], transientStreak: 0, combine });

// The mode can only change while no page has been saved yet.
export const canChangeCombine = (q: BatchQueue) => !q.combinedSheetId && !q.items.some((i) => i.sheetId);

export const setCombine = (q: BatchQueue, combine: boolean): BatchQueue => (canChangeCombine(q) ? { ...q, combine } : q);

export const isTransientReason = (reason: string) => TRANSIENT_REASONS.has(reason);

const patch = (q: BatchQueue, id: string, fn: (item: BatchItem) => BatchItem): BatchQueue => ({
  ...q,
  items: q.items.map((item) => (item.id === id ? fn(item) : item)),
});

export function addItems(q: BatchQueue, entries: { id: string; uri: string }[]): BatchQueue {
  const start = q.items.reduce((max, i) => Math.max(max, i.page), 0);
  const added = entries.map((e, i): BatchItem => ({ ...e, page: start + i + 1, status: 'waiting' }));
  return { ...q, items: [...q.items, ...added] };
}

// After a restart nothing is actually reading: pages already saved count as done, the rest go back in line.
export function recoverQueue(q: BatchQueue): BatchQueue {
  // Batches persisted before the combine option existed were per-page if anything was saved.
  const combine = typeof q.combine === 'boolean' ? q.combine : !q.items.some((i) => i.sheetId);
  return {
    ...q,
    combine,
    items: q.items.map((i): BatchItem => {
      if (i.status !== 'reading' && i.status !== 'waiting') return i;
      if (i.sheetId) return { ...i, status: 'done', progressText: undefined, startedAt: undefined, error: undefined };
      return i.status === 'reading' ? { ...i, status: 'waiting', progressText: undefined, startedAt: undefined } : i;
    }),
  };
}

// Records the saved sheet before its source photo is deleted, so a crash in between cannot lose it.
export function markSaved(q: BatchQueue, id: string, sheetId: string, uri: string, entries?: number): BatchQueue {
  const item = q.items.find((i) => i.id === id);
  if (!item || item.status !== 'reading') return q;
  const next = patch(q, id, (i) => ({ ...i, sheetId, uri, ...(entries !== undefined ? { entries } : {}) }));
  return q.combine ? { ...next, combinedSheetId: sheetId } : next;
}

/** The sheet the next page should be merged into, or null when it should start a new one. */
export const combineTarget = (q: BatchQueue): string | null => (q.combine ? q.combinedSheetId ?? null : null);

// A cancelled read is not a failure: the page goes back in line untouched.
export function cancelItem(q: BatchQueue, id: string): BatchQueue {
  return patch(q, id, (i) => (i.status === 'reading' ? { ...i, status: 'waiting', progressText: undefined, startedAt: undefined } : i));
}

export const shouldAutoResume = (q: BatchQueue) => q.paused && q.pauseReason !== undefined && isTransientReason(q.pauseReason);

export const persistedItems = (items: BatchItem[]) => items.map(({ progressText: _progress, ...rest }) => rest);

export const nextWaiting = (q: BatchQueue) => q.items.find((i) => i.status === 'waiting');

export function startItem(q: BatchQueue, id: string, now: number): BatchQueue {
  return patch(q, id, (i) => ({ ...i, status: 'reading', startedAt: now, progressText: undefined, error: undefined }));
}

export function setProgress(q: BatchQueue, id: string, text: string): BatchQueue {
  return patch(q, id, (i) => (i.status === 'reading' ? { ...i, progressText: text } : i));
}

export function finishItem(q: BatchQueue, id: string, result: BatchResult, now: number): BatchQueue {
  const item = q.items.find((i) => i.id === id);
  if (!item || item.status !== 'reading') return q;
  const elapsed = Math.max(0, now - (item.startedAt ?? now));
  const clear = { progressText: undefined, startedAt: undefined };

  if (result.ok) {
    const status: BatchStatus = result.checkCount > 0 ? 'check' : 'done';
    return {
      ...patch(q, id, (i) => ({ ...i, ...clear, status, sheetId: result.sheetId, checkCount: result.checkCount, error: undefined })),
      durations: [...q.durations, elapsed].slice(-DURATION_WINDOW),
      transientStreak: 0,
    };
  }

  if (isTransientReason(result.reason)) {
    const streak = q.transientStreak + 1;
    const pause = streak >= TRANSIENT_PAUSE_AFTER;
    return {
      ...patch(q, id, (i) => ({ ...i, ...clear, status: 'waiting', error: result.reason })),
      transientStreak: streak,
      paused: q.paused || pause,
      pauseReason: pause ? result.reason : q.pauseReason,
    };
  }

  return {
    ...patch(q, id, (i) => ({ ...i, ...clear, status: 'failed', error: result.reason })),
    durations: [...q.durations, elapsed].slice(-DURATION_WINDOW),
    transientStreak: 0,
  };
}

export function retryItem(q: BatchQueue, id: string): BatchQueue {
  return patch(q, id, (i) => (i.status === 'failed' ? { ...i, status: 'waiting', error: undefined } : i));
}

export function retryAllFailed(q: BatchQueue): BatchQueue {
  return q.items.reduce((acc, i) => retryItem(acc, i.id), q);
}

export function removeItem(q: BatchQueue, id: string): BatchQueue {
  return { ...q, items: q.items.filter((i) => i.id !== id || i.status === 'reading') };
}

export function restoreItem(q: BatchQueue, item: BatchItem, index: number): BatchQueue {
  if (q.items.some((i) => i.id === item.id)) return q;
  const items = [...q.items];
  items.splice(Math.max(0, Math.min(index, items.length)), 0, item);
  return { ...q, items };
}

export const pauseQueue = (q: BatchQueue): BatchQueue => ({ ...q, paused: true, pauseReason: undefined });

export const resumeQueue = (q: BatchQueue): BatchQueue => ({ ...q, paused: false, pauseReason: undefined, transientStreak: 0 });

export interface BatchSummary {
  total: number;
  saved: number;
  done: number;
  check: number;
  failed: number;
  waiting: number;
  reading: number;
  finished: boolean;
}

export function summarize(items: BatchItem[]): BatchSummary {
  const count = (s: BatchStatus) => items.filter((i) => i.status === s).length;
  const done = count('done');
  const check = count('check');
  const waiting = count('waiting');
  const reading = count('reading');
  return {
    total: items.length,
    saved: done + check,
    done,
    check,
    failed: count('failed'),
    waiting,
    reading,
    finished: items.length > 0 && waiting === 0 && reading === 0,
  };
}

export function averagePageMs(durations: number[]): number {
  const recent = durations.slice(-DURATION_WINDOW);
  if (recent.length === 0) return DEFAULT_PAGE_MS;
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

// Remaining time = queued pages at the recent average, plus whatever is left of the current page.
export function estimateRemainingMs(q: BatchQueue, now: number): number {
  const avg = averagePageMs(q.durations);
  const waiting = q.items.filter((i) => i.status === 'waiting').length;
  const current = q.items.find((i) => i.status === 'reading');
  const currentLeft = current ? Math.max(avg * 0.15, avg - (now - (current.startedAt ?? now))) : 0;
  return waiting * avg + currentLeft;
}

export function formatEta(ms: number): string {
  if (ms <= 0) return '';
  const min = Math.round(ms / 60_000);
  if (min < 1) return 'less than a minute left';
  if (min < 60) return `about ${min} min left`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `about ${h} h ${m ? `${m} min ` : ''}left`;
}

export function batchSheetTitle(page: number, monthLabel: string | null): string {
  return monthLabel ? `${monthLabel} · page ${page}` : `Page ${page}`;
}

export const combinedSheetTitle = (monthLabel: string | null) => monthLabel ?? 'Log sheet';

export function combinedSummaryText(s: BatchSummary, items: BatchItem[], entries: number): string {
  const checks = items.reduce((sum, i) => sum + (i.status === 'check' ? i.checkCount ?? 0 : 0), 0);
  const noun = entries === 1 ? 'entry' : 'entries';
  const parts = [`${entries} ${noun} from ${s.saved} ${s.saved === 1 ? 'page' : 'pages'} saved in one sheet`];
  if (checks > 0) parts.push(`${checks} to check`);
  if (s.failed > 0) parts.push(`${s.failed} failed`);
  return parts.join(' · ');
}

export function summaryText(s: BatchSummary): string {
  const parts = [`${s.saved} ${s.saved === 1 ? 'page' : 'pages'} saved`];
  if (s.check > 0) parts.push(`${s.check} need${s.check === 1 ? 's' : ''} checking`);
  if (s.failed > 0) parts.push(`${s.failed} failed`);
  return parts.join(' · ');
}
