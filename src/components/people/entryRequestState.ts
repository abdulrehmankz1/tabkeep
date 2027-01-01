import { EntrySnapshot, isRequestStale, SentRequest } from '../../lib/entryRequest';

export type EntryRequestState = 'pending' | 'accepted' | 'rejected' | 'expired' | 'stale';

export function entryRequestState(
  request: SentRequest | undefined,
  entry: EntrySnapshot,
): EntryRequestState | null {
  if (!request || request.status === 'cancelled') return null;
  if (request.status === 'expired') return 'expired';
  return isRequestStale(request, entry) ? 'stale' : request.status;
}

export function canSendRequest(state: EntryRequestState | null): boolean {
  return state !== 'accepted';
}
