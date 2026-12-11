import TextRecognition, { TextLine } from '@react-native-ml-kit/text-recognition';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { LogSheetDraft } from './logSheet';
import { ExtraColumn, GroqFailReason, readLogSheetWithGroq } from './logSheetGroq';
import { deleteTempImage, orientUpright, releaseImage } from './orientImage';
import { analyzeLogSheet, countFlags, OcrWord, resolveStructuredSheet } from './logSheetParser';

// Every pass is an independent read; their words are pooled and each cell is decided by vote.
const FULL_PASS_WIDTHS = [2400, 1700];
const TILE_GRID = { cols: 3, rows: 4 };
const MAX_AI_CHECK_RATIO = 0.25;

export type LogSheetScan =
  | { ok: true; draft: LogSheetDraft; checkCount: number; truncated?: boolean }
  | { ok: false; reason: LogSheetFailReason };

export type LogSheetFailReason = 'unclear' | 'no-table' | 'ai-busy' | 'offline';

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PassResult {
  words: OcrWord[];
  angles: number[];
}

function lineAngle(line: TextLine): number | null {
  const pts = line.cornerPoints;
  const frame = line.frame;
  if (!pts || !frame || frame.width < frame.height * 3) return null;
  return Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Reads one region enlarged to `width` and maps word boxes back to original image coordinates.
async function recognizeRegion(uri: string, region: Region, isFull: boolean, width: number, keep: (cx: number, cy: number) => boolean): Promise<PassResult> {
  let ctx = ImageManipulator.manipulate(uri);
  let savedUri: string;
  try {
    if (!isFull) ctx = ctx.crop({ originX: region.x, originY: region.y, width: region.w, height: region.h });
    const ref = await ctx.resize({ width }).renderAsync();
    try {
      savedUri = (await ref.saveAsync({ compress: 0.95, format: SaveFormat.JPEG })).uri;
    } finally {
      releaseImage(ref);
    }
  } finally {
    releaseImage(ctx);
  }
  const scale = width / region.w;
  let result: Awaited<ReturnType<typeof TextRecognition.recognize>>;
  try {
    result = await TextRecognition.recognize(savedUri);
  } finally {
    deleteTempImage(savedUri);
  }
  const words: OcrWord[] = [];
  const angles: number[] = [];
  for (const line of (result.blocks ?? []).flatMap((b) => b.lines)) {
    const a = lineAngle(line);
    if (a !== null) angles.push(a);
    for (const el of line.elements?.length ? line.elements : [line]) {
      if (!el.frame) continue;
      const left = region.x + el.frame.left / scale;
      const top = region.y + el.frame.top / scale;
      const w = el.frame.width / scale;
      const h = el.frame.height / scale;
      if (keep(left + w / 2, top + h / 2)) words.push({ text: el.text, left, top, width: w, height: h });
    }
  }
  return { words, angles };
}

export function abortError(): Error {
  const e = new Error('Scan cancelled');
  e.name = 'AbortError';
  return e;
}

export const isAbortError = (e: unknown): boolean => e instanceof Error && e.name === 'AbortError';

const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw abortError();
};

// Decodes the photo once only when its size is unknown, freeing the pixels immediately.
async function imageSize(uri: string): Promise<{ width: number; height: number }> {
  const ctx = ImageManipulator.manipulate(uri);
  try {
    const ref = await ctx.renderAsync();
    const { width, height } = ref;
    releaseImage(ref);
    return { width, height };
  } finally {
    releaseImage(ctx);
  }
}

export async function readAllPasses(
  uri: string,
  opts: { width?: number; height?: number; signal?: AbortSignal } = {},
): Promise<{ words: OcrWord[]; skewRadians: number }> {
  const { signal } = opts;
  const { width: W, height: H } = opts.width && opts.height ? { width: opts.width, height: opts.height } : await imageSize(uri);
  const full: Region = { x: 0, y: 0, w: W, h: H };
  const passes: PassResult[] = [];

  for (const width of FULL_PASS_WIDTHS) {
    throwIfAborted(signal);
    passes.push(await recognizeRegion(uri, full, true, width, () => true));
  }

  const tw = W / TILE_GRID.cols;
  const th = H / TILE_GRID.rows;
  for (let r = 0; r < TILE_GRID.rows; r++) {
    for (let c = 0; c < TILE_GRID.cols; c++) {
      throwIfAborted(signal);
      const x = Math.max(0, c * tw - tw * 0.15);
      const y = Math.max(0, r * th - th * 0.15);
      const region = { x, y, w: Math.min(W, (c + 1) * tw + tw * 0.15) - x, h: Math.min(H, (r + 1) * th + th * 0.15) - y };
      const inCore = (cx: number, cy: number) => cx >= c * tw && cx < (c + 1) * tw && cy >= r * th && cy < (r + 1) * th;
      passes.push(await recognizeRegion(uri, region, false, 1600, inCore));
    }
  }
  throwIfAborted(signal);

  return { words: passes.flatMap((p) => p.words), skewRadians: medianOf(passes.flatMap((p) => p.angles)) };
}

type AiOutcome =
  | { kind: 'accepted'; scan: Extract<LogSheetScan, { ok: true }> }
  | { kind: 'doubtful'; scan: Extract<LogSheetScan, { ok: true }> }
  | { kind: 'failed'; reason: GroqFailReason | 'too-few-rows' };

const elapsed = (start: number, label: string) => {
  if (__DEV__) console.log(`[logSheetOcr] ${label} after ${Date.now() - start}ms`);
};

// Cloud vision read first; a doubtful read is kept as a backup in case on-device reading does worse.
async function scanWithAi(rawUri: string, onProgress?: (text: string) => void, extraColumns?: ExtraColumn[], signal?: AbortSignal): Promise<AiOutcome> {
  const result = await readLogSheetWithGroq(rawUri, { onProgress, extraColumns, signal });
  throwIfAborted(signal);
  if (!result.ok) return { kind: 'failed', reason: result.reason };
  const { read } = result;
  if (read.rows.length < 2) return { kind: 'failed', reason: 'too-few-rows' };
  const kinds = (extraColumns ?? []).flatMap((c) => (c.kind ? [{ id: c.id, kind: c.kind }] : []));
  const draft = resolveStructuredSheet(read.rows, read.headerText, new Date(), kinds);
  if (!draft || draft.rows.length < 2) return { kind: 'failed', reason: 'too-few-rows' };
  const checkCount = countFlags(draft.rows, 'check');
  const scan = { ok: true as const, draft: { ...draft, imageUri: rawUri }, checkCount, ...(read.truncated ? { truncated: true } : {}) };
  return checkCount > draft.rows.length * 10 * MAX_AI_CHECK_RATIO ? { kind: 'doubtful', scan } : { kind: 'accepted', scan };
}

function onDeviceFailure(ai: AiOutcome, fallback: 'unclear' | 'no-table'): LogSheetScan {
  if (ai.kind === 'doubtful') return ai.scan;
  if (ai.kind === 'failed' && ai.reason === 'rate-limited') return { ok: false, reason: 'ai-busy' };
  if (ai.kind === 'failed' && ai.reason === 'network') return { ok: false, reason: 'offline' };
  return { ok: false, reason: fallback };
}

export interface ScanOptions {
  extraColumns?: ExtraColumn[];
  // Aborting stops between steps and makes scanLogSheet reject with an AbortError (see isAbortError).
  signal?: AbortSignal;
}

export async function scanLogSheet(inputUri: string, onProgress?: (text: string) => void, options: ScanOptions = {}): Promise<LogSheetScan> {
  const { signal } = options;
  const start = Date.now();
  throwIfAborted(signal);
  onProgress?.('Straightening photo…');
  const { uri: rawUri, width, height } = await orientUpright(inputUri);
  elapsed(start, 'oriented');
  throwIfAborted(signal);
  onProgress?.('Reading with AI…');
  const ai = await scanWithAi(rawUri, onProgress, options.extraColumns, signal);
  elapsed(start, `AI ${ai.kind}`);
  if (ai.kind === 'accepted') return ai.scan;
  onProgress?.('Reading on device…');
  const { words, skewRadians } = await readAllPasses(rawUri, { width, height, signal });
  elapsed(start, 'on-device read');
  if (words.length < 25) return onDeviceFailure(ai, 'unclear');
  const analysis = analyzeLogSheet(words, { skewRadians });
  if (!analysis || analysis.draft.rows.length < 2) return onDeviceFailure(ai, 'no-table');
  if (analysis.readRatio < 0.15) return onDeviceFailure(ai, 'unclear');
  const checkCount = countFlags(analysis.draft.rows, 'check');
  if (ai.kind === 'doubtful' && ai.scan.checkCount <= checkCount) return ai.scan;
  return { ok: true, draft: { ...analysis.draft, imageUri: rawUri }, checkCount };
}
