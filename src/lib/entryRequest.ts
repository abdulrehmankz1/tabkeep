import { callRpc } from './rpcCall';
import { isShareAvailable, SHARE_BASE_URL } from './shareLink';

export type EntryRequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';

export interface EntrySnapshot {
  amount: number; // integer paisas
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: number;
}

export interface SentRequest {
  entryId: string;
  token: string;
  status: EntryRequestStatus;
  snapshot: EntrySnapshot;
  createdAt: number;
  respondedAt: number | null;
}

export interface IncomingRequest {
  requestId: string;
  ownerName: string | null;
  status: EntryRequestStatus;
  snapshot: EntrySnapshot;
  isOwner: boolean;
  replacesAccepted: boolean;
  replaced: boolean;
  replacementPending: boolean;
}

export type RequestResult<T> = { ok: true; data: T } | { ok: false; error: 'unavailable' | 'notFound' | 'failed' };

type ClosedStatus = Extract<EntryRequestStatus, 'cancelled' | 'expired'>;

export type IncomingRequestResult = RequestResult<IncomingRequest> | { ok: false; error: ClosedStatus };

export type CreateRequestResult = RequestResult<{ token: string }> | { ok: false; error: 'limited' };

export function isClosedStatus(status: unknown): status is ClosedStatus {
  return status === 'cancelled' || status === 'expired';
}

const TOKEN_PATTERN = /^[0-9a-f]{48}$/;
const REQUEST_ID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const STATUSES: readonly EntryRequestStatus[] = ['pending', 'accepted', 'rejected', 'cancelled', 'expired'];
const MISSING_FUNCTION_CODES = ['PGRST202', '42883'];
const LIMIT_REACHED_CODE = 'P0001';
const NOTE_MAX_LENGTH = 500;
const MAX_TIMESTAMP_MS = 8.64e15;

export function buildRequestUrl(token: string): string {
  return `${SHARE_BASE_URL}/#r=${encodeURIComponent(token)}`;
}

export function buildRequestMessage(ownerName: string | undefined, personName: string, url: string): string {
  const from = ownerName?.trim() ? ` (${ownerName.trim()} ki taraf se)` : '';
  return `Assalam o Alaikum ${personName.trim()}, hisaab ki ek nayi entry hai${from}. Link kholein aur Accept ya Reject karein: ${url}`;
}

export function normalizeRequestToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const token = raw.trim().toLowerCase();
  return TOKEN_PATTERN.test(token) ? token : null;
}

export function mirrorSnapshot(snapshot: EntrySnapshot): EntrySnapshot {
  return { ...snapshot, direction: snapshot.direction === 'gave' ? 'received' : 'gave' };
}

export function canAddRequest(request: IncomingRequest): boolean {
  return request.status === 'accepted' && !request.isOwner && !request.replaced;
}

function comparableNote(note: string | null | undefined): string {
  return Array.from((note ?? '').trim()).slice(0, NOTE_MAX_LENGTH).join('').trim();
}

export function isRequestStale(request: Pick<SentRequest, 'snapshot'>, entry: EntrySnapshot): boolean {
  const { snapshot } = request;
  return (
    snapshot.amount !== entry.amount ||
    snapshot.direction !== entry.direction ||
    snapshot.occurredAt !== entry.occurredAt ||
    comparableNote(snapshot.note) !== comparableNote(entry.note)
  );
}

type Row = Record<string, unknown>;

function asRow(raw: unknown): Row | null {
  const row: unknown = Array.isArray(raw) ? raw[0] : raw;
  return row && typeof row === 'object' ? (row as Row) : null;
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= MAX_TIMESTAMP_MS;
}

function parseStatus(value: unknown): EntryRequestStatus | null {
  return STATUSES.find((status) => status === value) ?? null;
}

function parseSnapshot(row: Row): EntrySnapshot | null {
  const { amount, direction, note, occurred_at: occurredAt } = row;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) return null;
  if (direction !== 'gave' && direction !== 'received') return null;
  if (!isTimestamp(occurredAt)) return null;
  if (note !== null && note !== undefined && typeof note !== 'string') return null;
  return { amount, direction, note: note?.trim() || undefined, occurredAt };
}

export function parseSentRequests(raw: unknown): SentRequest[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): SentRequest[] => {
    const row = asRow(item);
    if (!row || typeof row.entry_id !== 'string' || !row.entry_id) return [];
    const token = normalizeRequestToken(row.token);
    const status = parseStatus(row.status);
    const snapshot = parseSnapshot(row);
    if (!token || !status || !snapshot || !isTimestamp(row.created_at)) return [];
    return [
      {
        entryId: row.entry_id,
        token,
        status,
        snapshot,
        createdAt: row.created_at,
        respondedAt: isTimestamp(row.responded_at) ? row.responded_at : null,
      },
    ];
  });
}

export function parseIncomingRequest(raw: unknown): IncomingRequest | null {
  const row = asRow(raw);
  if (!row || typeof row.request_id !== 'string' || !REQUEST_ID_PATTERN.test(row.request_id)) return null;
  const status = parseStatus(row.status);
  const snapshot = parseSnapshot(row);
  if (!status || !snapshot) return null;
  const ownerName = typeof row.owner_name === 'string' ? row.owner_name.trim() : '';
  return {
    requestId: row.request_id,
    ownerName: ownerName || null,
    status,
    snapshot,
    isOwner: row.is_owner === true,
    replacesAccepted: row.replaces_accepted === true,
    replaced: row.replaced === true,
    replacementPending: row.replacement_pending === true,
  };
}

async function call(
  fn: string,
  args?: Record<string, unknown>,
): Promise<{ ok: true; data: unknown } | { ok: false; error: 'unavailable' | 'failed'; code?: string }> {
  if (!isShareAvailable()) return { ok: false, error: 'unavailable' };
  const res = await callRpc(fn, args);
  if (res.ok) return res;
  const missing = res.code !== undefined && MISSING_FUNCTION_CODES.includes(res.code);
  return { ok: false, error: missing ? 'unavailable' : res.error, code: res.code };
}

async function callForIncoming(fn: string, rawToken: string, args?: Row): Promise<IncomingRequestResult> {
  const token = normalizeRequestToken(rawToken);
  if (!token) return { ok: false, error: 'notFound' };
  const res = await call(fn, { p_token: token, ...args });
  if (!res.ok) return { ok: false, error: res.error };
  const row = asRow(res.data);
  if (row?.ok === false) return { ok: false, error: row.reason === 'not_found' ? 'notFound' : 'failed' };
  if (isClosedStatus(row?.status)) return { ok: false, error: row.status };
  const data = parseIncomingRequest(row);
  return data ? { ok: true, data } : { ok: false, error: 'failed' };
}

export async function createEntryRequest(entryId: string): Promise<CreateRequestResult> {
  const res = await call('create_entry_request', { p_entry_id: entryId });
  if (!res.ok) return { ok: false, error: res.code === LIMIT_REACHED_CODE ? 'limited' : res.error };
  const token = normalizeRequestToken(asRow(res.data)?.token);
  return token ? { ok: true, data: { token } } : { ok: false, error: 'failed' };
}

export async function cancelEntryRequest(entryId: string): Promise<RequestResult<null>> {
  const res = await call('cancel_entry_request', { p_entry_id: entryId });
  return res.ok ? { ok: true, data: null } : { ok: false, error: res.error };
}

export async function listEntryRequests(): Promise<RequestResult<SentRequest[]>> {
  const res = await call('list_my_entry_requests');
  return res.ok ? { ok: true, data: parseSentRequests(res.data) } : { ok: false, error: res.error };
}

export function getIncomingRequest(token: string): Promise<IncomingRequestResult> {
  return callForIncoming('get_entry_request', token);
}

export function respondToRequest(token: string, accept: boolean): Promise<IncomingRequestResult> {
  return callForIncoming('respond_entry_request', token, { p_accept: accept });
}
