const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ isLocalAuth: false, supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('../lib/sync/syncEngine', () => ({ syncNow: jest.fn(() => Promise.resolve()) }));
jest.spyOn(require('react-native').AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as any);
jest.mock('../store/useAppFlowStore', () => {
  const { create } = require('zustand');
  return { useAppFlowStore: create(() => ({ isSignedIn: true })) };
});

import { AppState } from 'react-native';
import {
  buildShareMessage,
  buildShareUrl,
  createShareLink,
  ensureSynced,
  listMyShares,
  parseShares,
  revokeShareLink,
  isShareBaseUsable,
  SHARE_BASE_URL,
} from '../lib/shareLink';
import { SHARE_POLL_MS, useShareStore } from '../store/useShareStore';
import { useAppFlowStore } from '../store/useAppFlowStore';
import { useSyncStore } from '../store/useSyncStore';

beforeEach(() => {
  mockRpc.mockReset();
  useShareStore.setState({ shares: {} });
  (useAppFlowStore as any).setState({ isSignedIn: true });
});

describe('url and message', () => {
  it('builds the share url', () => {
    expect(buildShareUrl('abc')).toBe(`${SHARE_BASE_URL}/#t=abc`);
  });
  it('builds a friendly message with the url and names', () => {
    const m = buildShareMessage('Zain', 'Abdul', 'https://x/?t=1');
    expect(m).toContain('Assalam o Alaikum Abdul');
    expect(m).toContain('Zain');
    expect(m.endsWith('https://x/?t=1')).toBe(true);
    expect(buildShareMessage(undefined, 'Abdul', 'u')).not.toContain('()');
  });
});

describe('rpc wrappers', () => {
  it('creates a link', async () => {
    mockRpc.mockResolvedValue({ data: { token: 'tok' }, error: null });
    expect(await createShareLink('p1')).toEqual({ ok: true, data: { token: 'tok' } });
    expect(mockRpc).toHaveBeenCalledWith('create_share_link', { p_person_id: 'p1' });
  });
  it('accepts an array-shaped result', async () => {
    mockRpc.mockResolvedValue({ data: [{ token: 'tok' }], error: null });
    expect(await createShareLink('p1')).toEqual({ ok: true, data: { token: 'tok' } });
  });
  it('fails softly on error, bad data, and thrown errors', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect((await createShareLink('p1')).ok).toBe(false);
    mockRpc.mockResolvedValueOnce({ data: {}, error: null });
    expect((await createShareLink('p1')).ok).toBe(false);
    mockRpc.mockRejectedValueOnce(new Error('network'));
    expect(await revokeShareLink('p1')).toEqual({ ok: false, error: 'failed' });
  });
  it('revokes', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    expect((await revokeShareLink('p1')).ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('revoke_share_link', { p_person_id: 'p1' });
  });
  it('lists and normalises shares', async () => {
    mockRpc.mockResolvedValue({
      data: [
        { person_id: 'p1', token: 't', created_at: 1, last_viewed_at: 5, viewing_until: 9, viewing: true, view_count: 3, active: true },
        { bad: true },
      ],
      error: null,
    });
    const res = await listMyShares();
    expect(res.ok && res.data).toEqual([
      { personId: 'p1', token: 't', createdAt: 1, lastViewedAt: 5, viewingUntil: 9, viewing: true, viewCount: 3, active: true },
    ]);
    expect(parseShares(null)).toEqual([]);
  });
});

describe('ensureSynced', () => {
  it('resolves true when already synced', async () => {
    useSyncStore.setState({ status: 'synced', pendingChanges: false });
    expect(await ensureSynced(50)).toBe(true);
  });
  it('resolves false on timeout', async () => {
    useSyncStore.setState({ status: 'syncing', pendingChanges: false });
    expect(await ensureSynced(30)).toBe(false);
  });
  it('resolves true once synced arrives', async () => {
    useSyncStore.setState({ status: 'syncing', pendingChanges: false });
    const p = ensureSynced(1000);
    useSyncStore.getState().markSynced(Date.now());
    expect(await p).toBe(true);
  });
});

describe('useShareStore', () => {
  const rows = [
    { person_id: 'p1', token: 't', last_viewed_at: 5, viewing: true, view_count: 1, active: true },
    { person_id: 'p2', token: 't2', last_viewed_at: null, viewing: false, view_count: 0, active: false },
  ];

  it('refresh stores only active shares by person with viewing flag', async () => {
    mockRpc.mockResolvedValue({ data: rows, error: null });
    await useShareStore.getState().refresh();
    const s = useShareStore.getState().shares;
    expect(Object.keys(s)).toEqual(['p1']);
    expect(s.p1.viewing).toBe(true);
  });

  it('keeps old data and stays silent on network error', async () => {
    useShareStore.setState({ shares: { p1: { personId: 'p1' } as any } });
    mockRpc.mockRejectedValue(new Error('offline'));
    await expect(useShareStore.getState().refresh()).resolves.toBeUndefined();
    expect(useShareStore.getState().shares.p1).toBeDefined();
  });

  it('does not call the server when signed out', async () => {
    (useAppFlowStore as any).setState({ isSignedIn: false });
    await useShareStore.getState().refresh();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('polls on an interval and stops when the last consumer leaves', async () => {
    jest.useFakeTimers();
    try {
      mockRpc.mockResolvedValue({ data: [], error: null });
      const st = useShareStore.getState();
      st.startPolling();
      st.startPolling();
      await jest.advanceTimersByTimeAsync(0);
      const afterStart = mockRpc.mock.calls.length;
      await jest.advanceTimersByTimeAsync(SHARE_POLL_MS * 2);
      expect(mockRpc.mock.calls.length).toBe(afterStart + 2);
      st.stopPolling();
      await jest.advanceTimersByTimeAsync(SHARE_POLL_MS);
      expect(mockRpc.mock.calls.length).toBe(afterStart + 3);
      st.stopPolling();
      await jest.advanceTimersByTimeAsync(SHARE_POLL_MS * 3);
      expect(mockRpc.mock.calls.length).toBe(afterStart + 3);
      expect(AppState.addEventListener).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('share base url and sign-out race', () => {
  it('rejects non-https and query bases', () => {
    expect(isShareBaseUsable('http://x.com')).toBe(false);
    expect(isShareBaseUsable('https://x.com/?a=1')).toBe(false);
    expect(isShareBaseUsable('https://x.com/share')).toBe(true);
  });
  it('drops a refresh that resolves after sign-out', async () => {
    let release: (v: unknown) => void = () => undefined;
    mockRpc.mockReturnValue(new Promise((r) => (release = r)));
    const p = useShareStore.getState().refresh();
    (useAppFlowStore as any).setState({ isSignedIn: false });
    useShareStore.getState().clear();
    release({ data: [{ person_id: 'p1', token: 't', active: true }], error: null });
    await p;
    expect(useShareStore.getState().shares).toEqual({});
  });
});
