import { isLocalAuth, supabase } from './supabase';

const RPC_TIMEOUT_MS = 20_000;

export type RpcResult =
  | { ok: true; data: unknown }
  | { ok: false; error: 'unavailable' | 'failed'; code?: string };

export async function callRpc(fn: string, args?: Record<string, unknown>): Promise<RpcResult> {
  if (isLocalAuth || !supabase) return { ok: false, error: 'unavailable' };
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), RPC_TIMEOUT_MS);
    });
    const { data, error } = await Promise.race([Promise.resolve(supabase.rpc(fn, args)), timeout]).finally(() => clearTimeout(timer));
    if (error) return { ok: false, error: 'failed', code: error.code };
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'failed' };
  }
}
