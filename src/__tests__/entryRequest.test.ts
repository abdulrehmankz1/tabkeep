const mockRpc = jest.fn();
const mockSupabase = { isLocalAuth: false, supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } as unknown };
jest.mock('../lib/supabase', () => ({
  get isLocalAuth() {
    return mockSupabase.isLocalAuth;
  },
  get supabase() {
    return mockSupabase.supabase;
  },
}));
jest.mock('../lib/sync/syncEngine', () => ({ syncNow: jest.fn(() => Promise.resolve()) }));

import {
  buildRequestMessage,
  buildRequestUrl,
  cancelEntryRequest,
  createEntryRequest,
  EntrySnapshot,
  getIncomingRequest,
  isRequestStale,
  listEntryRequests,
  mirrorSnapshot,
  normalizeRequestToken,
  parseIncomingRequest,
  parseSentRequests,
  respondToRequest,
} from '../lib/entryRequest';
import { createShareLink, SHARE_BASE_URL } from '../lib/shareLink';

const TOKEN = 'ab'.repeat(24);
const REQUEST_ID = '11111111-2222-4333-8444-555555555555';
const snapshot: EntrySnapshot = { amount: 50000, direction: 'gave', note: 'Food', occurredAt: 1_700_000_000_000 };
const figures = { amount: 50000, direction: 'gave', note: 'Food', occurred_at: 1_700_000_000_000 };
const incomingRow = { ok: true, request_id: REQUEST_ID, owner_name: 'Ahmed', status: 'pending', is_owner: false, ...figures };
const sentRow = { entry_id: 'e1', token: TOKEN, status: 'pending', created_at: 5, responded_at: null, ...figures };

beforeEach(() => {
  mockRpc.mockReset();
  mockSupabase.isLocalAuth = false;
});

describe('link, message and token', () => {
  it('puts the token in the fragment', () => {
    expect(buildRequestUrl(TOKEN)).toBe(`${SHARE_BASE_URL}/#r=${TOKEN}`);
  });
  it('names both sides and ends with the link', () => {
    const message = buildRequestMessage(' Ahmed ', 'Areesh', 'https://x/#r=1');
    expect(message).toContain('Areesh');
    expect(message).toContain('(Ahmed ki taraf se)');
    expect(message.endsWith('https://x/#r=1')).toBe(true);
    expect(buildRequestMessage(undefined, 'Areesh', 'u')).not.toContain('(');
  });
  it('accepts only 48 hex characters', () => {
    expect(normalizeRequestToken(` ${TOKEN.toUpperCase()} `)).toBe(TOKEN);
    for (const bad of ['', 'abc', `${TOKEN}a`, 'z'.repeat(48), null, undefined, 5, [TOKEN]]) {
      expect(normalizeRequestToken(bad)).toBeNull();
    }
  });
});

describe('mirroring and staleness', () => {
  it('flips only the direction and does not mutate', () => {
    expect(mirrorSnapshot(snapshot)).toEqual({ ...snapshot, direction: 'received' });
    expect(mirrorSnapshot(mirrorSnapshot(snapshot))).toEqual(snapshot);
    expect(snapshot.direction).toBe('gave');
  });
  it('is stale when any figure differs', () => {
    expect(isRequestStale({ snapshot }, snapshot)).toBe(false);
    expect(isRequestStale({ snapshot }, { ...snapshot, amount: 1 })).toBe(true);
    expect(isRequestStale({ snapshot }, { ...snapshot, direction: 'received' })).toBe(true);
    expect(isRequestStale({ snapshot }, { ...snapshot, occurredAt: 1 })).toBe(true);
    expect(isRequestStale({ snapshot }, { ...snapshot, note: 'Lunch' })).toBe(true);
    expect(isRequestStale({ snapshot }, { ...snapshot, note: undefined })).toBe(true);
  });
  it('ignores blank, padded and server-capped notes', () => {
    const noNote = { ...snapshot, note: undefined };
    expect(isRequestStale({ snapshot: noNote }, { ...snapshot, note: '  ' })).toBe(false);
    expect(isRequestStale({ snapshot }, { ...snapshot, note: ' Food\n' })).toBe(false);
    const capped = { ...snapshot, note: '😀'.repeat(500) };
    expect(isRequestStale({ snapshot: capped }, { ...snapshot, note: '😀'.repeat(900) })).toBe(false);
  });
});

describe('parsing', () => {
  it('reads an incoming request', () => {
    expect(parseIncomingRequest(incomingRow)).toEqual({
      requestId: REQUEST_ID, ownerName: 'Ahmed', status: 'pending', snapshot, isOwner: false, replacesAccepted: false,
      replaced: false, replacementPending: false,
    });
    expect(parseIncomingRequest({ ...incomingRow, replaces_accepted: true })?.replacesAccepted).toBe(true);
    expect(parseIncomingRequest({ ...incomingRow, replaced: true })).toMatchObject({ replaced: true, replacementPending: false });
    expect(parseIncomingRequest({ ...incomingRow, replacement_pending: true })).toMatchObject({ replaced: false, replacementPending: true });
    expect(parseIncomingRequest({ ...incomingRow, replaced: 'yes', replacement_pending: 1 })).toMatchObject({ replaced: false, replacementPending: false });
    expect(parseIncomingRequest({ ...incomingRow, owner_name: ' ', note: null })).toMatchObject({
      ownerName: null, snapshot: { note: undefined },
    });
  });
  it.each([
    ['status', 'maybe'], ['amount', '50000'], ['amount', 0], ['amount', -1], ['amount', 1.5], ['amount', 2 ** 60],
    ['direction', 'took'], ['note', 7], ['occurred_at', null], ['occurred_at', 9e15], ['request_id', '../x'], ['request_id', 4],
  ])('rejects a bad %s (%p)', (key, value) => {
    expect(parseIncomingRequest({ ...incomingRow, [key]: value })).toBeNull();
  });
  it('drops only the malformed sent rows', () => {
    const rows = [sentRow, null, 'x', { ...sentRow, entry_id: '' }, { ...sentRow, token: 'x' }, { ...sentRow, amount: null }, { ...sentRow, created_at: null }];
    expect(parseSentRequests(rows)).toEqual([
      { entryId: 'e1', token: TOKEN, status: 'pending', snapshot, createdAt: 5, respondedAt: null },
    ]);
    expect(parseSentRequests({})).toEqual([]);
  });
});

describe('rpc wrappers', () => {
  it('creates from the entry id alone', async () => {
    mockRpc.mockResolvedValue({ data: { token: TOKEN }, error: null });
    expect(await createEntryRequest('e1')).toEqual({ ok: true, data: { token: TOKEN } });
    expect(mockRpc).toHaveBeenCalledWith('create_entry_request', { p_entry_id: 'e1' });
  });
  it('fails on a malformed token', async () => {
    mockRpc.mockResolvedValue({ data: { token: 'x' }, error: null });
    expect(await createEntryRequest('e1')).toEqual({ ok: false, error: 'failed' });
  });
  it('cancels and lists', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await cancelEntryRequest('e1')).toEqual({ ok: true, data: null });
    expect(mockRpc).toHaveBeenCalledWith('cancel_entry_request', { p_entry_id: 'e1' });
    mockRpc.mockResolvedValueOnce({ data: [sentRow], error: null });
    expect(await listEntryRequests()).toMatchObject({ ok: true, data: [{ entryId: 'e1' }] });
  });
  it('gets and answers', async () => {
    mockRpc.mockResolvedValueOnce({ data: incomingRow, error: null });
    expect(await getIncomingRequest(TOKEN.toUpperCase())).toMatchObject({ ok: true, data: { requestId: REQUEST_ID } });
    expect(mockRpc).toHaveBeenLastCalledWith('get_entry_request', { p_token: TOKEN });
    mockRpc.mockResolvedValueOnce({ data: { ...incomingRow, status: 'rejected' }, error: null });
    expect(await respondToRequest(TOKEN, true)).toMatchObject({ ok: true, data: { status: 'rejected' } });
    expect(mockRpc).toHaveBeenLastCalledWith('respond_entry_request', { p_token: TOKEN, p_accept: true });
  });
  it.each(['cancelled', 'expired'])('reports a %s request without figures', async (status) => {
    mockRpc.mockResolvedValue({ data: { ok: true, status }, error: null });
    expect(await getIncomingRequest(TOKEN)).toEqual({ ok: false, error: status });
    expect(await respondToRequest(TOKEN, true)).toEqual({ ok: false, error: status });
  });
  it('separates not found, own request and malformed answers', async () => {
    expect(await getIncomingRequest('bad')).toEqual({ ok: false, error: 'notFound' });
    expect(mockRpc).not.toHaveBeenCalled();
    mockRpc.mockResolvedValueOnce({ data: { ok: false, reason: 'not_found' }, error: null });
    expect(await getIncomingRequest(TOKEN)).toEqual({ ok: false, error: 'notFound' });
    mockRpc.mockResolvedValueOnce({ data: { ok: false, reason: 'own_request' }, error: null });
    expect(await respondToRequest(TOKEN, true)).toEqual({ ok: false, error: 'failed' });
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await getIncomingRequest(TOKEN)).toEqual({ ok: false, error: 'failed' });
  });
  it('reports a server without the migration as unavailable, other errors as failed', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } });
    expect(await listEntryRequests()).toEqual({ ok: false, error: 'unavailable' });
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002' } });
    expect(await createEntryRequest('e1')).toEqual({ ok: false, error: 'failed' });
    mockRpc.mockRejectedValueOnce(new Error('offline'));
    expect(await listEntryRequests()).toEqual({ ok: false, error: 'failed' });
  });
  it('tells the request limit apart from a connection problem', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001' } });
    expect(await createEntryRequest('e1')).toEqual({ ok: false, error: 'limited' });
  });
  it('is unavailable for local accounts without calling the server', async () => {
    mockSupabase.isLocalAuth = true;
    expect(await createEntryRequest('e1')).toEqual({ ok: false, error: 'unavailable' });
    expect(await getIncomingRequest(TOKEN)).toEqual({ ok: false, error: 'unavailable' });
    expect(mockRpc).not.toHaveBeenCalled();
  });
  it('times out', async () => {
    jest.useFakeTimers();
    try {
      mockRpc.mockReturnValue(new Promise(() => undefined));
      const pending = listEntryRequests();
      await jest.advanceTimersByTimeAsync(20_000);
      expect(await pending).toEqual({ ok: false, error: 'failed' });
    } finally {
      jest.useRealTimers();
    }
  });
  it('keeps the share link error shape', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    expect(await createShareLink('p1')).toStrictEqual({ ok: false, error: 'failed' });
  });
});
