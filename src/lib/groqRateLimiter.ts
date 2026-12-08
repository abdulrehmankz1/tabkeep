// Groq free-tier budget tracker. Groq refills tokens continuously, so both the header snapshot and the
// local 60s window of spent tokens are modelled as refilling linearly; the stricter of the two wins.
// Output tokens (OTPM) are a separate bucket that drains at limit/60s and counts max_tokens up front.

export interface HeaderSource {
  get(name: string): string | null;
}

const WINDOW_MS = 60_000;
const DEFAULT_TOKENS_PER_MINUTE = 8000;
const DEFAULT_OUTPUT_TOKENS_PER_MINUTE = 1000;
const DEFAULT_MAX_WAIT_SEC = 60;

interface LimiterState {
  tokenLimit: number;
  remainingTokens: number | null;
  tokensAt: number;
  tokensResetAt: number;
  remainingRequests: number | null;
  requestsResetAt: number;
  blockedUntil: number;
  spent: { at: number; tokens: number }[];
  outputLimit: number;
  outputUsed: number;
  outputAt: number;
}

const fresh = (): LimiterState => ({
  tokenLimit: DEFAULT_TOKENS_PER_MINUTE,
  remainingTokens: null,
  tokensAt: 0,
  tokensResetAt: 0,
  remainingRequests: null,
  requestsResetAt: 0,
  blockedUntil: 0,
  spent: [],
  outputLimit: DEFAULT_OUTPUT_TOKENS_PER_MINUTE,
  outputUsed: 0,
  outputAt: 0,
});

let state = fresh();

export function resetGroqRateLimiter(): void {
  state = fresh();
}

// Parses Groq reset durations such as "17.07s", "1m26.4s", "142ms", "2h0m3s" or a bare "12" into seconds.
export function parseResetDuration(value: string | null | undefined): number | null {
  if (value == null) return null;
  const v = value.trim();
  if (v === '') return null;
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
  const re = /(\d+(?:\.\d+)?)(ms|h|m|s)/g;
  let total = 0;
  let consumed = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(v)) !== null) {
    if (match.index !== consumed) return null;
    const n = Number(match[1]);
    total += match[2] === 'h' ? n * 3600 : match[2] === 'm' ? n * 60 : match[2] === 's' ? n : n / 1000;
    consumed = re.lastIndex;
  }
  return consumed === v.length && consumed > 0 ? total : null;
}

const toInt = (v: string | null | undefined): number | null => {
  if (v == null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const prune = (now: number) => {
  state.spent = state.spent.filter((e) => now - e.at < WINDOW_MS);
};

export function recordGroqResponse(headers: HeaderSource | null | undefined, usedTokens: number, now = Date.now()): void {
  if (usedTokens > 0) state.spent.push({ at: now, tokens: usedTokens });
  prune(now);
  if (!headers || typeof headers.get !== 'function') return;
  const limit = toInt(headers.get('x-ratelimit-limit-tokens'));
  if (limit && limit > 0) state.tokenLimit = limit;
  const remTokens = toInt(headers.get('x-ratelimit-remaining-tokens'));
  const tokenReset = parseResetDuration(headers.get('x-ratelimit-reset-tokens'));
  if (remTokens !== null) {
    state.remainingTokens = remTokens;
    state.tokensAt = now;
    state.tokensResetAt = now + (tokenReset ?? WINDOW_MS / 1000) * 1000;
  }
  const remRequests = toInt(headers.get('x-ratelimit-remaining-requests'));
  const requestReset = parseResetDuration(headers.get('x-ratelimit-reset-requests'));
  if (remRequests !== null) {
    state.remainingRequests = remRequests;
    state.requestsResetAt = now + (requestReset ?? 0) * 1000;
  }
}

// Seconds the server asked us to back off after a 429.
export function noteGroqRateLimited(retryAfterSec: number, now = Date.now()): void {
  state.blockedUntil = Math.max(state.blockedUntil, now + retryAfterSec * 1000);
}

// Reads retry-after first, then the reset header of whichever limit ran out.
export function retryAfterFromHeaders(headers: HeaderSource | null | undefined): number | null {
  if (!headers || typeof headers.get !== 'function') return null;
  const retry = parseResetDuration(headers.get('retry-after'));
  if (retry !== null) return retry;
  if (toInt(headers.get('x-ratelimit-remaining-requests')) === 0) return parseResetDuration(headers.get('x-ratelimit-reset-requests'));
  return parseResetDuration(headers.get('x-ratelimit-reset-tokens'));
}

export function getDailyRemaining(now = Date.now()): number | null {
  if (state.remainingRequests === null) return null;
  return state.remainingRequests === 0 && now >= state.requestsResetAt ? null : state.remainingRequests;
}

function outputUsedAt(now: number): number {
  return Math.max(0, state.outputUsed - ((now - state.outputAt) * state.outputLimit) / WINDOW_MS);
}

function addOutput(delta: number, now: number): void {
  state.outputUsed = Math.max(0, outputUsedAt(now) + delta);
  state.outputAt = now;
}

// Holds max_tokens against the output budget before a call; settle with the real completion count afterwards.
export function reserveGroqOutput(maxTokens: number, now = Date.now()): void {
  addOutput(maxTokens, now);
}

export function settleGroqOutput(reserved: number, actual: number, now = Date.now()): void {
  addOutput(actual - reserved, now);
}

export function getGroqOutputLimit(): number {
  return state.outputLimit;
}

export interface GroqLimitInfo {
  scope: string | null;
  limit: number | null;
  used: number | null;
  requested: number | null;
  retryAfterSec: number | null;
  tooLarge: boolean;
}

const numAfter = (msg: string, label: string): number | null => {
  const m = msg.match(new RegExp(String.raw`${label}:?\s*(\d[\d,]*)`, 'i'));
  return m ? Number(m[1].replace(/,/g, '')) : null;
};

// Parses Groq limit errors like "Rate limit reached ... (OTPM): Limit 1000, Used 591, Requested 950. Please try again in 32.46s."
export function parseGroqLimitMessage(message: string | null | undefined): GroqLimitInfo {
  const msg = message ?? '';
  const scope = msg.match(/\(([A-Z]{2,5})\)/)?.[1] ?? null;
  const retry = msg.match(/try again in\s+((?:\d+(?:\.\d+)?(?:ms|h|m|s))+)/i)?.[1];
  return {
    scope,
    limit: numAfter(msg, 'Limit'),
    used: numAfter(msg, 'Used'),
    requested: numAfter(msg, 'Requested'),
    retryAfterSec: retry ? parseResetDuration(retry) : null,
    tooLarge: /request too large/i.test(msg),
  };
}

// Applies what a limit error taught us: the real limit, the server's view of usage and its back-off.
export function noteGroqLimitError(info: GroqLimitInfo, now = Date.now()): void {
  if (info.scope === 'OTPM') {
    if (info.limit && info.limit > 0) state.outputLimit = info.limit;
    if (info.used !== null) {
      state.outputUsed = info.used;
      state.outputAt = now;
    }
  } else if (info.scope === 'TPM' && info.limit && info.limit > 0) {
    state.tokenLimit = info.limit;
  }
  if (info.retryAfterSec !== null && !info.tooLarge) noteGroqRateLimited(info.retryAfterSec, now);
}

const STEP_MS = 100;
const HORIZON_MS = 3_600_000;

function tokensAvailable(now: number): number {
  const local = state.spent.reduce((sum, e) => sum + e.tokens * Math.max(0, 1 - (now - e.at) / WINDOW_MS), 0);
  let available = state.tokenLimit - local;
  if (state.remainingTokens !== null && now < state.tokensResetAt) {
    const span = state.tokensResetAt - state.tokensAt;
    const refilled = span > 0 ? ((now - state.tokensAt) / span) * (state.tokenLimit - state.remainingTokens) : 0;
    available = Math.min(available, state.remainingTokens + refilled);
  }
  return available;
}

// Milliseconds until `estimatedTokens` (and `outputTokens` of output budget) fit; 0 when a request can go now.
export function groqWaitMs(estimatedTokens: number, now = Date.now(), outputTokens = 0): number {
  prune(now);
  const need = Math.min(estimatedTokens, state.tokenLimit);
  let wait = Math.max(0, state.blockedUntil - now);
  const outExcess = outputUsedAt(now) + Math.min(outputTokens, state.outputLimit) - state.outputLimit;
  if (outExcess > 0) wait = Math.max(wait, Math.ceil(((outExcess / state.outputLimit) * WINDOW_MS) / STEP_MS) * STEP_MS);
  if (state.remainingRequests === 0 && now < state.requestsResetAt) wait = Math.max(wait, state.requestsResetAt - now);
  while (wait < HORIZON_MS && tokensAvailable(now + wait) < need) wait += STEP_MS;
  return wait;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('aborted'));
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new Error('aborted'));
    };
    signal?.addEventListener('abort', onAbort);
  });

// Waits until the estimated request fits; resolves false (without waiting) when that would exceed maxWaitSec.
export async function waitForGroqCapacity(
  estimatedTokens: number,
  onWait?: (seconds: number) => void,
  signal?: AbortSignal,
  maxWaitSec = DEFAULT_MAX_WAIT_SEC,
  outputTokens = 0,
): Promise<boolean> {
  let ms = groqWaitMs(estimatedTokens, Date.now(), outputTokens);
  if (ms > maxWaitSec * 1000) return false;
  while (ms > 0) {
    onWait?.(Math.ceil(ms / 1000));
    await sleep(Math.min(1000, ms), signal);
    ms = groqWaitMs(estimatedTokens, Date.now(), outputTokens);
  }
  return true;
}
