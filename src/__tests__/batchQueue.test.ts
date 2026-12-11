import * as Q from '../lib/batchQueue';

const seed = (n: number) =>
  Q.addItems(Q.emptyQueue(), Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, uri: `file:///batch/p${i + 1}.jpg` })));
const status = (q: Q.BatchQueue) => q.items.map((i) => i.status);

describe('batchQueue', () => {
  it('numbers pages in order and continues numbering when more are added', () => {
    const q = Q.addItems(seed(2), [{ id: 'x', uri: 'u' }]);
    expect(q.items.map((i) => i.page)).toEqual([1, 2, 3]);
    expect(status(q)).toEqual(['waiting', 'waiting', 'waiting']);
  });

  it('processes strictly in order: waiting → reading → done/check', () => {
    let q = seed(3);
    expect(Q.nextWaiting(q)?.id).toBe('p1');
    q = Q.startItem(q, 'p1', 0);
    q = Q.setProgress(q, 'p1', 'AI is busy — retrying in 12s…');
    expect(q.items[0].progressText).toContain('retrying');
    expect(Q.nextWaiting(q)?.id).toBe('p2');
    q = Q.finishItem(q, 'p1', { ok: true, sheetId: 's1', checkCount: 0 }, 30_000);
    expect(q.items[0]).toMatchObject({ status: 'done', sheetId: 's1', progressText: undefined });
    q = Q.finishItem(Q.startItem(q, 'p2', 30_000), 'p2', { ok: true, sheetId: 's2', checkCount: 4 }, 70_000);
    expect(q.items[1]).toMatchObject({ status: 'check', checkCount: 4 });
    expect(q.durations).toEqual([30_000, 40_000]);
  });

  it('marks hard failures failed and keeps going', () => {
    let q = Q.startItem(seed(2), 'p1', 0);
    q = Q.finishItem(q, 'p1', { ok: false, reason: 'unclear' }, 5000);
    expect(q.items[0]).toMatchObject({ status: 'failed', error: 'unclear' });
    expect(Q.nextWaiting(q)?.id).toBe('p2');
    expect(q.paused).toBe(false);
  });

  it('requeues transient failures and pauses when offline or busy twice in a row', () => {
    let q = Q.finishItem(Q.startItem(seed(2), 'p1', 0), 'p1', { ok: false, reason: 'ai-busy' }, 1000);
    expect(q.items[0].status).toBe('waiting');
    expect(q.paused).toBe(false);
    q = Q.finishItem(Q.startItem(q, 'p1', 1000), 'p1', { ok: false, reason: 'ai-busy' }, 2000);
    expect(q).toMatchObject({ paused: true, pauseReason: 'ai-busy' });
    expect(q.durations).toEqual([]);

    let off = Q.finishItem(Q.startItem(seed(1), 'p1', 0), 'p1', { ok: false, reason: 'offline' }, 10);
    expect(off.paused).toBe(false);
    off = Q.finishItem(Q.startItem(off, 'p1', 10), 'p1', { ok: false, reason: 'offline' }, 20);
    expect(off).toMatchObject({ paused: true, pauseReason: 'offline' });
    expect(Q.resumeQueue(off)).toMatchObject({ paused: false, pauseReason: undefined, transientStreak: 0 });
  });

  it('auto-resumes only offline or busy pauses, never a manual one', () => {
    expect(Q.shouldAutoResume({ ...seed(1), paused: true, pauseReason: 'offline' })).toBe(true);
    expect(Q.shouldAutoResume({ ...seed(1), paused: true, pauseReason: 'ai-busy' })).toBe(true);
    expect(Q.shouldAutoResume(Q.pauseQueue(seed(1)))).toBe(false);
    expect(Q.shouldAutoResume(seed(1))).toBe(false);
  });

  it('puts a cancelled read back in line without failing it', () => {
    const q = Q.cancelItem(Q.setProgress(Q.startItem(seed(2), 'p1', 0), 'p1', 'Reading…'), 'p1');
    expect(q.items[0]).toMatchObject({ status: 'waiting', progressText: undefined, startedAt: undefined, error: undefined });
    expect(q.transientStreak).toBe(0);
    expect(Q.nextWaiting(q)?.id).toBe('p1');
  });

  it('treats a page saved before a crash as done on recovery', () => {
    const saved = Q.markSaved(Q.startItem(seed(2), 'p1', 0), 'p1', 's1', 'file:///log-sheets/p1.jpg');
    expect(saved.items[0]).toMatchObject({ status: 'reading', sheetId: 's1', uri: 'file:///log-sheets/p1.jpg' });
    const q = Q.recoverQueue(saved);
    expect(q.items[0]).toMatchObject({ status: 'done', sheetId: 's1' });
    expect(Q.nextWaiting(q)?.id).toBe('p2');
  });

  it('does not persist live progress text', () => {
    const q = Q.setProgress(Q.startItem(seed(1), 'p1', 0), 'p1', 'retrying in 5s');
    expect(Q.persistedItems(q.items)[0]).not.toHaveProperty('progressText');
  });

  it('ignores results for items no longer reading', () => {
    const q = seed(1);
    expect(Q.finishItem(q, 'p1', { ok: true, sheetId: 's', checkCount: 0 }, 1)).toBe(q);
    expect(Q.finishItem(q, 'missing', { ok: false, reason: 'unclear' }, 1)).toBe(q);
  });

  it('recovers pages stuck in reading after a restart', () => {
    const q = Q.recoverQueue(Q.setProgress(Q.startItem(seed(2), 'p1', 0), 'p1', 'Reading…'));
    expect(q.items[0]).toMatchObject({ status: 'waiting', progressText: undefined, startedAt: undefined });
  });

  it('retries one or all failed pages', () => {
    let q = seed(3);
    for (const id of ['p1', 'p2']) q = Q.finishItem(Q.startItem(q, id, 0), id, { ok: false, reason: 'no-table' }, 1);
    expect(status(Q.retryItem(q, 'p1'))).toEqual(['waiting', 'failed', 'waiting']);
    expect(status(Q.retryAllFailed(q))).toEqual(['waiting', 'waiting', 'waiting']);
    expect(Q.retryAllFailed(q).items[0].error).toBeUndefined();
  });

  it('removes items but never the one being read', () => {
    const q = Q.startItem(seed(2), 'p1', 0);
    expect(Q.removeItem(q, 'p1').items).toHaveLength(2);
    expect(Q.removeItem(q, 'p2').items.map((i) => i.id)).toEqual(['p1']);
  });

  it('restores a removed item at its old index', () => {
    const q = seed(3);
    const removed = q.items[1];
    const restored = Q.restoreItem(Q.removeItem(q, removed.id), removed, 1);
    expect(restored.items.map((i) => i.id)).toEqual(q.items.map((i) => i.id));
    expect(Q.restoreItem(q, removed, 1).items).toHaveLength(3);
  });

  it('summarizes and reports finished', () => {
    let q = seed(3);
    q = Q.finishItem(Q.startItem(q, 'p1', 0), 'p1', { ok: true, sheetId: 'a', checkCount: 0 }, 1);
    q = Q.finishItem(Q.startItem(q, 'p2', 0), 'p2', { ok: true, sheetId: 'b', checkCount: 2 }, 1);
    expect(Q.summarize(q.items).finished).toBe(false);
    q = Q.finishItem(Q.startItem(q, 'p3', 0), 'p3', { ok: false, reason: 'unclear' }, 1);
    const s = Q.summarize(q.items);
    expect(s).toMatchObject({ total: 3, saved: 2, done: 1, check: 1, failed: 1, finished: true });
    expect(Q.summaryText(s)).toBe('2 pages saved · 1 needs checking · 1 failed');
    expect(Q.summarize([]).finished).toBe(false);
  });

  it('estimates remaining time from recent page durations', () => {
    let q = seed(5);
    expect(Q.estimateRemainingMs(q, 0)).toBe(5 * Q.DEFAULT_PAGE_MS);
    q = Q.finishItem(Q.startItem(q, 'p1', 0), 'p1', { ok: true, sheetId: 'a', checkCount: 0 }, 20_000);
    q = Q.finishItem(Q.startItem(q, 'p2', 20_000), 'p2', { ok: true, sheetId: 'b', checkCount: 0 }, 60_000);
    expect(Q.averagePageMs(q.durations)).toBe(30_000);
    q = Q.startItem(q, 'p3', 60_000);
    // 2 waiting × 30s + 20s left on the current page
    expect(Q.estimateRemainingMs(q, 70_000)).toBe(80_000);
    // overrunning the average never drops the current page below a small floor
    expect(Q.estimateRemainingMs(q, 200_000)).toBe(60_000 + 4_500);
  });

  it('keeps only a recent window of durations', () => {
    expect(Q.averagePageMs([100_000, 100_000, 10, 10, 10, 10, 10, 10])).toBe(10);
  });

  it('formats ETA and sheet titles', () => {
    expect(Q.formatEta(0)).toBe('');
    expect(Q.formatEta(20_000)).toBe('less than a minute left');
    expect(Q.formatEta(14 * 60_000)).toBe('about 14 min left');
    expect(Q.formatEta(95 * 60_000)).toBe('about 1 h 35 min left');
    expect(Q.batchSheetTitle(3, null)).toBe('Page 3');
    expect(Q.batchSheetTitle(3, 'March 2026')).toBe('March 2026 · page 3');
  });
});

describe('batchQueue combine mode', () => {
  it('defaults to combining and lets the mode change only until something is saved', () => {
    let q = seed(2);
    expect(q.combine).toBe(true);
    q = Q.setCombine(q, false);
    expect(q.combine).toBe(false);
    q = Q.startItem(Q.setCombine(q, true), 'p1', 0);
    q = Q.markSaved(q, 'p1', 's1', 'file:///sheets/p1.jpg', 10);
    expect(Q.canChangeCombine(q)).toBe(false);
    expect(Q.setCombine(q, false).combine).toBe(true);
  });

  it('first saved page sets the combined sheet, later pages target it', () => {
    let q = seed(3);
    expect(Q.combineTarget(q)).toBeNull();
    q = Q.markSaved(Q.startItem(q, 'p1', 0), 'p1', 's1', 'u1', 10);
    expect(q.combinedSheetId).toBe('s1');
    q = Q.finishItem(q, 'p1', { ok: true, sheetId: 's1', checkCount: 1 }, 1000);
    expect(Q.combineTarget(q)).toBe('s1');
    q = Q.finishItem(Q.startItem(q, 'p2', 1000), 'p2', { ok: false, reason: 'unclear' }, 2000);
    expect(Q.nextWaiting(q)?.id).toBe('p3');
    q = Q.markSaved(Q.startItem(q, 'p3', 2000), 'p3', 's1', 'u3', 10);
    q = Q.finishItem(q, 'p3', { ok: true, sheetId: 's1', checkCount: 2 }, 3000);
    q = Q.retryItem(q, 'p2');
    expect(Q.nextWaiting(q)?.id).toBe('p2');
    q = Q.markSaved(Q.startItem(q, 'p2', 3000), 'p2', 's1', 'u2', 10);
    q = Q.finishItem(q, 'p2', { ok: true, sheetId: 's1', checkCount: 0 }, 4000);
    expect(q.items.map((i) => [i.sheetId, i.entries])).toEqual([['s1', 10], ['s1', 10], ['s1', 10]]);
    expect(Q.combinedSummaryText(Q.summarize(q.items), q.items, 30)).toBe('30 entries from 3 pages saved in one sheet · 3 to check');
  });

  it('separate mode never records a combined sheet', () => {
    let q = Q.setCombine(seed(1), false);
    q = Q.markSaved(Q.startItem(q, 'p1', 0), 'p1', 's1', 'u1', 10);
    expect(q.combinedSheetId).toBeUndefined();
    expect(Q.combineTarget(q)).toBeNull();
  });

  it('recovers old persisted batches as per-page when they already saved sheets', () => {
    const legacy = { ...seed(2), combine: undefined as unknown as boolean };
    legacy.items[0] = { ...legacy.items[0], status: 'done', sheetId: 's1' };
    expect(Q.recoverQueue(legacy).combine).toBe(false);
    expect(Q.recoverQueue({ ...seed(1), combine: undefined as unknown as boolean }).combine).toBe(true);
  });

  it('keeps the combined sheet across a restart mid-save', () => {
    let q = Q.markSaved(Q.startItem(seed(2), 'p1', 0), 'p1', 's1', 'u1', 10);
    q = Q.recoverQueue(q);
    expect(q.items[0].status).toBe('done');
    expect(q.combinedSheetId).toBe('s1');
    expect(Q.nextWaiting(q)?.id).toBe('p2');
  });
});
