import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  HeaderSource,
  noteGroqLimitError,
  noteGroqRateLimited,
  parseGroqLimitMessage,
  recordGroqResponse,
  reserveGroqOutput,
  retryAfterFromHeaders,
  settleGroqOutput,
  waitForGroqCapacity,
} from './groqRateLimiter';
import type { CustomColumnKind } from './logSheetColumns';
import { StructuredCellRow } from './logSheetParser';
import { deleteTempImage, releaseImage } from './orientImage';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'qwen/qwen3.8-27b';
const IMAGE_WIDTH = 1600;
const MAX_BASE64_CHARS = 3_500_000;
const TIMEOUT_MS = 30_000;
// Free tier caps OUTPUT at 1000 tokens/min and counts max_tokens up front; a 31-row pipe table needs ~800.
const MAX_TOKENS = 950;
const PROMPT_TOKENS_ESTIMATE = 2100;
export const GROQ_SCAN_TOKEN_ESTIMATE = PROMPT_TOKENS_ESTIMATE + MAX_TOKENS;
const MAX_AUTO_RETRY_SEC = 70;

export interface ExtraColumn {
  id: string;
  label: string;
  kind?: CustomColumnKind;
}

type CellKey = Exclude<keyof StructuredCellRow, 'extra'>;
const COMPACT_FIELDS: CellKey[] = ['rhPresent', 'kwhPresent', 'diesel', 'maintenance', 'cost', 'remarks'];
const FULL_FIELDS: CellKey[] = ['rhPresent', 'rhPrevious', 'rhDiff', 'kwhPresent', 'kwhPrevious', 'kwhDiff', 'diesel', 'maintenance', 'cost', 'remarks'];

// Pipe-separated rows without the derivable Previous/Difference columns keep output inside the per-minute budget.
export function buildPrompt(extra: ExtraColumn[] = []): string {
  const extraLabels = extra.map((c) => c.label.replace(/[|\n]/g, ' ').trim());
  const tail = extraLabels.map((l) => ` | ${l}`).join('');
  const rowTail = extraLabels.map((l) => `|${l}`).join('');
  return `Transcribe this handwritten generator log sheet. Table columns left to right: Date | Present R/H | Previous R/H | Difference | Present amount | Previous amount | Difference | Benefit | Maintenance | Cost | Remarks${tail}.
Output plain text only, no JSON, no explanation.
Line 1: the title/month text above the table.
Line 2: Previous R/H|Previous amount of the FIRST data row only.
Then one line per data row, top to bottom:
day|Present R/H|Present amount|Benefit|Maintenance|Cost|Remarks${rowTail}
- day = day number only (01-06-25 -> 1). Skip Previous and Difference columns.
- Copy numbers EXACTLY as written with decimal points (4460.5, 44525.92). Never compute or correct.
- 0 or o circle = 0. Empty cell = empty field; drop trailing empty fields.
- Remarks: copy any written words (e.g. Warm-up), never drop them.`;
}

export interface GroqLogSheetRead {
  headerText: string;
  rows: StructuredCellRow[];
  // The reply hit max_tokens; the cut-off last row was dropped, so later rows may be missing.
  truncated: boolean;
}

const warn = (msg: string) => {
  if (__DEV__) console.warn(`[logSheetGroq] ${msg}`);
};

const cell = (v: string | undefined): string | null => {
  const t = (v ?? '').trim();
  return t === '' || t.toLowerCase() === 'null' ? null : t;
};

const splitPipes = (line: string): string[] => {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map((f) => f.trim());
};

const dayOf = (field: string): number | null => {
  const m = field.match(/^(\d{1,2})(?!\d)(?![.,]\d)/);
  if (!m) return null;
  const d = Number(m[1]);
  return d >= 1 && d <= 31 ? d : null;
};

function toRow(fields: string[], extra: ExtraColumn[], day: number): StructuredCellRow | null {
  const full = extra.length === 0 && fields.length >= 11;
  const keys = full ? FULL_FIELDS : COMPACT_FIELDS;
  const row: StructuredCellRow = { date: String(day), rhPrevious: null, rhDiff: null, kwhPrevious: null, kwhDiff: null };
  keys.forEach((k, i) => {
    row[k] = cell(fields[i + 1]);
  });
  if (extra.length) {
    row.extra = {};
    extra.forEach((c, i) => {
      row.extra![c.id] = cell(fields[keys.length + 1 + i]);
    });
  }
  const hasValue = keys.some((k) => row[k] !== null) || Object.values(row.extra ?? {}).some((v) => v !== null);
  return hasValue ? row : null;
}

// Common OCR look-alikes inside numbers (O/o for 0, l/I for 1, S for 5).
const normalizeDigits = (v: string): string => v.trim().replace(/[Oo]/g, '0').replace(/[lI]/g, '1').replace(/S/g, '5');

// Only a line whose first two fields are numbers is the previous-values line, not an echoed template.
const looksLikePrevious = (fields: string[]): boolean =>
  fields.length >= 2 && fields.slice(0, 2).every((f) => /^\d[\d.,]*$/.test(normalizeDigits(f)));

// Parses the compact pipe reply: header line, first-row previous values, then one line per data row.
export function parseGroqContent(content: unknown, opts: { extraColumns?: ExtraColumn[]; truncated?: boolean } = {}): GroqLogSheetRead | null {
  if (typeof content !== 'string') return null;
  const extra = opts.extraColumns ?? [];
  const truncated = opts.truncated === true;
  const lines = content
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/```\w*/g, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && !/^\|?[\s:-]+(\|[\s:-]*)+\|?$/.test(l));
  if (truncated && lines.length) lines.pop();

  let headerText = '';
  let previous: string[] | null = null;
  const rows: StructuredCellRow[] = [];
  lines.forEach((line, i) => {
    const fields = splitPipes(line);
    const day = line.includes('|') ? dayOf(fields[0]) : null;
    if (day !== null) {
      const row = toRow(fields, extra, day);
      if (row) rows.push(row);
    } else if (line.includes('|') && rows.length === 0 && previous === null && looksLikePrevious(fields)) {
      previous = fields;
    } else if (i === 0 && !line.includes('|')) {
      headerText = line;
    }
  });
  if (rows.length === 0) return null;
  if (previous) {
    const [rh, kwh] = previous as string[];
    rows[0].rhPrevious = rows[0].rhPrevious ?? cell(rh);
    rows[0].kwhPrevious = rows[0].kwhPrevious ?? cell(kwh);
  }
  return { headerText, rows, truncated };
}

async function encodeImage(uri: string): Promise<string | null> {
  const ctx = ImageManipulator.manipulate(uri);
  try {
    const ref = await ctx.resize({ width: IMAGE_WIDTH }).renderAsync();
    try {
      for (const compress of [0.8, 0.6]) {
        const saved = await ref.saveAsync({ compress, format: SaveFormat.JPEG, base64: true });
        deleteTempImage(saved.uri);
        if (saved.base64 && saved.base64.length <= MAX_BASE64_CHARS) return saved.base64;
      }
      return null;
    } finally {
      releaseImage(ref);
    }
  } finally {
    releaseImage(ctx);
  }
}

export type GroqFailReason = 'no-key' | 'rate-limited' | 'network' | 'bad-response' | 'cancelled';
export type GroqResult = { ok: true; read: GroqLogSheetRead } | { ok: false; reason: GroqFailReason; retryAfterSec?: number };

export interface GroqReadOptions {
  onProgress?: (text: string) => void;
  signal?: AbortSignal;
  extraColumns?: ExtraColumn[];
}

type Attempt = GroqResult | { ok: false; reason: 'rate-limited'; retryAfterSec?: number; retryable: true };

interface GroqReply {
  choices?: { message?: { content?: unknown }; finish_reason?: string }[];
  usage?: { total_tokens?: number; completion_tokens?: number };
}

const busyText = (s: number) => `AI is busy — retrying in ${s}s…`;

async function errorMessage(res: Response): Promise<string> {
  try {
    const text = typeof res.text === 'function' ? await res.text() : '';
    try {
      const msg = (JSON.parse(text) as { error?: { message?: unknown } })?.error?.message;
      return typeof msg === 'string' ? msg : text;
    } catch {
      return text;
    }
  } catch {
    return '';
  }
}

async function requestOnce(key: string, base64: string, extra: ExtraColumn[], signal?: AbortSignal): Promise<Attempt> {
  if (signal?.aborted) return { ok: false, reason: 'cancelled' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  // A timed-out call may still have been billed, so the reservation is only released when the server refused it.
  reserveGroqOutput(MAX_TOKENS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        max_tokens: MAX_TOKENS,
        reasoning_effort: 'none',
        reasoning_format: 'hidden',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: buildPrompt(extra) },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
            ],
          },
        ],
      }),
    });
    const headers = res.headers as HeaderSource | undefined;
    if (!res.ok) {
      settleGroqOutput(MAX_TOKENS, 0);
      const message = res.status === 429 || res.status === 413 ? await errorMessage(res) : '';
      const info = parseGroqLimitMessage(message);
      const noRetry = headers?.get?.('x-should-retry') === 'false';
      if (info.tooLarge || (res.status === 413 && noRetry)) {
        noteGroqLimitError(info);
        warn(`request too large for ${info.scope ?? 'limit'} ${info.limit ?? '?'} (requested ${info.requested ?? '?'}) — lower max_tokens`);
        return { ok: false, reason: 'bad-response' };
      }
      if (res.status === 429) {
        recordGroqResponse(headers, 0);
        noteGroqLimitError(info);
        const retryAfterSec = info.retryAfterSec ?? retryAfterFromHeaders(headers) ?? undefined;
        if (retryAfterSec !== undefined) noteGroqRateLimited(retryAfterSec);
        warn(`HTTP 429 ${info.scope ?? ''}, retry after ${retryAfterSec ?? '?'}s`);
        return { ok: false, reason: 'rate-limited', retryAfterSec, retryable: true };
      }
      warn(`HTTP ${res.status}`);
      return { ok: false, reason: res.status >= 500 ? 'network' : 'bad-response' };
    }
    const data = (await res.json()) as GroqReply;
    const completion = data?.usage?.completion_tokens;
    if (typeof completion === 'number') {
      settleGroqOutput(MAX_TOKENS, completion);
    }
    recordGroqResponse(headers, data?.usage?.total_tokens ?? GROQ_SCAN_TOKEN_ESTIMATE);
    const choice = data?.choices?.[0];
    const truncated = choice?.finish_reason === 'length';
    if (truncated) warn(`reply hit max_tokens (${MAX_TOKENS}); last row dropped`);
    const read = parseGroqContent(choice?.message?.content, { extraColumns: extra, truncated });
    if (!read) {
      warn('unparseable response');
      return { ok: false, reason: 'bad-response' };
    }
    return { ok: true, read };
  } catch (e) {
    if (signal?.aborted) return { ok: false, reason: 'cancelled' };
    warn(e instanceof Error ? e.message : 'request failed');
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// Waits for budget, sends the photo and retries a 429 once when the server asks for a short pause.
export async function readLogSheetWithGroq(uri: string, opts: GroqReadOptions = {}): Promise<GroqResult> {
  const { onProgress, signal, extraColumns = [] } = opts;
  const key = process.env.EXPO_PUBLIC_GROQ_API_KEY;
  if (!key) return { ok: false, reason: 'no-key' };
  if (signal?.aborted) return { ok: false, reason: 'cancelled' };
  let base64: string | null;
  try {
    base64 = await encodeImage(uri);
  } catch (e) {
    warn(e instanceof Error ? e.message : 'encode failed');
    return { ok: false, reason: 'bad-response' };
  }
  if (!base64) return { ok: false, reason: 'bad-response' };

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ready = await waitForGroqCapacity(
        PROMPT_TOKENS_ESTIMATE + MAX_TOKENS,
        (s) => onProgress?.(busyText(s)),
        signal,
        MAX_AUTO_RETRY_SEC,
        MAX_TOKENS,
      );
      if (!ready) return { ok: false, reason: 'rate-limited' };
      onProgress?.('Reading with AI…');
      const result = await requestOnce(key, base64, extraColumns, signal);
      if (result.ok || !('retryable' in result)) return result;
      const wait = result.retryAfterSec;
      // The limiter now holds the server's back-off, so the next loop counts it down before retrying.
      if (attempt === 1 || wait === undefined || wait > MAX_AUTO_RETRY_SEC) return { ok: false, reason: 'rate-limited', retryAfterSec: wait };
    }
  } catch (e) {
    if (signal?.aborted) return { ok: false, reason: 'cancelled' };
    warn(e instanceof Error ? e.message : 'aborted');
    return { ok: false, reason: 'network' };
  }
  return { ok: false, reason: 'rate-limited' };
}
