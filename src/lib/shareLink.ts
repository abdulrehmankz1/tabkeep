import { isLocalAuth, supabase } from './supabase';
import { syncNow } from './sync/syncEngine';
import { useSyncStore } from '../store/useSyncStore';

export const SHARE_BASE_URL = (process.env.EXPO_PUBLIC_SHARE_BASE_URL || 'https://abdulrehmankz1.github.io/tabkeep-share').replace(/\/+$/, '');

export interface ShareInfo {
  personId: string;
  token: string;
  createdAt: number | null;
  lastViewedAt: number | null;
  viewingUntil: number | null;
  viewing: boolean;
  viewCount: number;
  active: boolean;
}

export type ShareResult<T> = { ok: true; data: T } | { ok: false; error: 'unavailable' | 'failed' };

const PLACEHOLDER_HOST = 'tabkeep-share.example.com';

export function isShareBaseUsable(base: string = SHARE_BASE_URL): boolean {
  if (!/^https:\/\/[^/?#\s]+(\/[^?#\s]*)?$/i.test(base)) return false;
  return __DEV__ || !base.includes(PLACEHOLDER_HOST);
}

export function isShareAvailable(): boolean {
  return !isLocalAuth && !!supabase && isShareBaseUsable();
}

export function buildShareUrl(token: string): string {
  return `${SHARE_BASE_URL}/#t=${encodeURIComponent(token)}`;
}

export function buildShareMessage(ownerName: string | undefined, personName: string, url: string): string {
  const from = ownerName?.trim() ? ` (${ownerName.trim()} ki taraf se)` : '';
  return `Assalam o Alaikum ${personName.trim()}, yeh aap ka hisaab hai${from}. Link kholein, nayi entries khud update hoti rehti hain: ${url}`;
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function parseShares(raw: unknown): ShareInfo[] {
  if (!Array.isArray(raw)) return [];
  const out: ShareInfo[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r.person_id !== 'string' || typeof r.token !== 'string') continue;
    out.push({
      personId: r.person_id,
      token: r.token,
      createdAt: num(r.created_at),
      lastViewedAt: num(r.last_viewed_at),
      viewingUntil: num(r.viewing_until),
      viewing: r.viewing === true,
      viewCount: num(r.view_count) ?? 0,
      active: r.active !== false,
    });
  }
  return out;
}

const RPC_TIMEOUT_MS = 20_000;

async function call(fn: string, args?: Record<string, unknown>): Promise<ShareResult<unknown>> {
  if (!isShareAvailable() || !supabase) return { ok: false, error: 'unavailable' };
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), RPC_TIMEOUT_MS);
    });
    const { data, error } = await Promise.race([Promise.resolve(supabase.rpc(fn, args)), timeout]).finally(() => clearTimeout(timer));
    if (error) return { ok: false, error: 'failed' };
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'failed' };
  }
}

export async function createShareLink(personId: string): Promise<ShareResult<{ token: string }>> {
  const res = await call('create_share_link', { p_person_id: personId });
  if (!res.ok) return res;
  const d = res.data as { token?: unknown } | null;
  const row = Array.isArray(res.data) ? (res.data[0] as { token?: unknown } | undefined) : d;
  const token = row?.token;
  if (typeof token !== 'string' || !token) return { ok: false, error: 'failed' };
  return { ok: true, data: { token } };
}

export async function revokeShareLink(personId: string): Promise<ShareResult<null>> {
  const res = await call('revoke_share_link', { p_person_id: personId });
  return res.ok ? { ok: true, data: null } : res;
}

export async function listMyShares(): Promise<ShareResult<ShareInfo[]>> {
  const res = await call('list_my_shares');
  return res.ok ? { ok: true, data: parseShares(res.data) } : res;
}

export const SYNC_WAIT_MS = 15_000;

export function ensureSynced(timeoutMs = SYNC_WAIT_MS): Promise<boolean> {
  if (useSyncStore.getState().status === 'synced' && !useSyncStore.getState().pendingChanges) return Promise.resolve(true);
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      unsub();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    const unsub = useSyncStore.subscribe((s) => {
      if (s.status === 'synced' && !s.pendingChanges) finish(true);
    });
    try {
      syncNow().then(
        () => {
          const s = useSyncStore.getState();
          if (s.status === 'synced' && !s.pendingChanges) finish(true);
        },
        () => undefined,
      );
    } catch {
      // keep waiting until timeout
    }
  });
}
