import { CellFlag, LogRow, LogSheetDraft, METER_GROUPS, newRowId, NumericLogField, round2 } from './logSheet';
import type { CustomColumn } from './logSheetColumns';

export interface OcrWord {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Token {
  text: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

const EPS = 0.005;
const near = (a: number, b: number) => Math.abs(a - b) < EPS;
const median = (values: number[]) => {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

// Handwritten digits ML Kit commonly reads as letters.
const DIGIT_LOOKALIKES: Record<string, string> = {
  o: '0', O: '0', D: '0', Q: '0', U: '0', u: '0', '°': '0', e: '0', c: '0', C: '0',
  I: '1', l: '1', i: '1', '|': '1', '!': '1', j: '1', J: '1',
  Z: '2', z: '2',
  A: '4', y: '4', h: '4',
  S: '5', s: '5', $: '5',
  G: '6', b: '6',
  T: '7',
  B: '8', '&': '8',
  g: '9', q: '9',
};
const SEPARATORS = /[.,\-·•:_~'`]/;
const THOUSANDS_GROUPED = /^\d+(?:,\d{2})*(?:,\d{3})+$/;

export interface ParsedNumber {
  value: number;
  substituted: boolean;
  subs: number;
  digits: string;
}

export function parseHandwrittenNumber(text: string): ParsedNumber | null {
  let substituted = false;
  let subs = 0;
  let letters = 0;
  let mapped = '';
  for (const ch of text.trim()) {
    if (/\d/.test(ch)) mapped += ch;
    else if (ch === ',') mapped += ',';
    else if (SEPARATORS.test(ch)) mapped += '.';
    else if (DIGIT_LOOKALIKES[ch]) {
      mapped += DIGIT_LOOKALIKES[ch];
      if (!'oOD'.includes(ch)) {
        substituted = true;
        subs++;
      }
    } else letters++;
  }
  const digits = mapped.replace(/[.,]/g, '').length;
  if (digits === 0 || letters > digits / 2) return null;
  mapped = THOUSANDS_GROUPED.test(mapped) ? mapped.replace(/,/g, '') : mapped.replace(/,/g, '.');
  mapped = mapped.replace(/\.+/g, '.').replace(/^\.|\.$/g, '');
  const lastDot = mapped.lastIndexOf('.');
  if (lastDot !== -1) mapped = mapped.slice(0, lastDot).replace(/\./g, '') + mapped.slice(lastDot);
  const value = Number(mapped);
  if (!mapped || Number.isNaN(value)) return null;
  return { value, substituted: substituted || letters > 0, subs: subs + letters, digits: mapped };
}


function dateGroups(text: string): number[] {
  let mapped = '';
  for (const ch of text) mapped += /\d/.test(ch) ? ch : (DIGIT_LOOKALIKES[ch] ?? ' ');
  return mapped.split(/\D+/).filter(Boolean).map(Number);
}


const MONTH_PATTERNS = [/jan/, /feb/, /mar/, /apr/, /may/, /j?un[e3]|sune/, /jul/, /aug/, /sep/, /oct/, /nov/, /dec/];

interface Read {
  v: number;
  w: number;
}

// Clean digit strings are trusted more than reads that needed letter-to-digit fixes.
const readWeight = (n: ParsedNumber) => 1 / (1 + n.subs);

interface Tok extends Token {
  num: ParsedNumber | null;
}

type MeterKind = 'rh' | 'kwh';
type CellResult = { value: number | null; flag?: CellFlag };

const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

function mode<T>(values: T[], eq: (a: T, b: T) => boolean): { value: T; count: number } | null {
  let best: { value: T; count: number } | null = null;
  for (const v of values) {
    const count = values.filter((o) => eq(o, v)).length;
    if (!best || count > best.count) best = { value: v, count };
  }
  return best;
}

// Groups values into clusters wherever the sorted gap exceeds `gap`.
function cluster1d<T>(items: T[], key: (t: T) => number, gap: number): T[][] {
  const sorted = [...items].sort((a, b) => key(a) - key(b));
  const out: T[][] = [];
  for (const it of sorted) {
    const last = out[out.length - 1];
    if (last && key(it) - key(last[last.length - 1]) <= gap) last.push(it);
    else out.push([it]);
  }
  return out;
}

interface MeterFit {
  v: number;
  decimals: number;
  penalty: number;
}

const fitsRef = (v: number, ref: number) => v >= ref * 0.9 && v <= ref * 1.1;

// Matches a read to the column's scale: restores a dropped decimal point (4452592 -> 44525.92)
// and strips stray ruling-line marks glued to the front (|44525.92 -> 44525.92).
function fitMeter(n: ParsedNumber, ref: number): MeterFit | null {
  const [int, dec = ''] = n.digits.split('.');
  for (let trim = 0; trim <= Math.max(0, int.length - 3); trim++) {
    const head = int.slice(trim);
    const penalty = trim === 0 ? 1 : 0.5;
    if (dec) {
      const v = Number(`${head}.${dec}`);
      if (fitsRef(v, ref)) return { v: round2(v), decimals: dec.length, penalty };
      continue;
    }
    for (let k = 0; k <= 3; k++) {
      const v = Number(head) / 10 ** k;
      if (fitsRef(v, ref)) return { v: round2(v), decimals: k, penalty: penalty * (k ? 0.8 : 1) };
    }
  }
  return null;
}

function isDateLike(text: string): boolean {
  return /\d.*[-./].*\d.*[-./]/.test(text) || dateGroups(text).length >= 3;
}

function splitColumns(xs: number[], minGap: number): number[] {
  if (xs.length === 0) return [];
  const sorted = [...xs].sort((a, b) => a - b);
  let bestGap = 0;
  let at = -1;
  for (let i = 1; i < sorted.length; i++) {
    const g = sorted[i] - sorted[i - 1];
    if (g > bestGap) {
      bestGap = g;
      at = i;
    }
  }
  if (bestGap < minGap) return [median(sorted)];
  return [median(sorted.slice(0, at)), median(sorted.slice(at))];
}

interface Lattice {
  indexOf: (cy: number) => number;
  count: number;
  top: number;
}

function buildLattice(seeds: Token[]): Lattice | null {
  const h = median(seeds.map((t) => t.h)) || 1;
  const rows = cluster1d(seeds, (t) => t.cy, h * 0.5).map((r) => median(r.map((t) => t.cy)));
  if (rows.length < 2) return null;
  const gaps = rows
    .slice(1)
    .map((c, i) => c - rows[i])
    .filter((g) => g > h * 0.4)
    .sort((a, b) => a - b);
  const pitch = median(gaps.slice(0, Math.max(1, Math.ceil(gaps.length * 0.6)))) || h * 1.5;
  const idx = [0];
  for (let i = 1; i < rows.length; i++) idx.push(idx[i - 1] + Math.max(1, Math.round((rows[i] - rows[i - 1]) / pitch)));
  const indexOf = (cy: number) => {
    let best = 0;
    for (let i = 1; i < rows.length; i++) if (Math.abs(rows[i] - cy) < Math.abs(rows[best] - cy)) best = i;
    return idx[best] + Math.round((cy - rows[best]) / pitch);
  };
  return { indexOf, count: idx[idx.length - 1] + 1, top: rows[0] - pitch * 0.6 };
}

function detectMonth(headerText: string, dateTexts: string[], now: Date): { year: number; month: number } {
  const lower = headerText.toLowerCase().replace(/\S*rem\S*|\S*mark\S*/g, ' ');
  const monthIdx = MONTH_PATTERNS.findIndex((p) => p.test(lower));
  const yearMatch = lower.match(/20[1-4]\d/);
  const months: number[] = [];
  const years: number[] = [];
  for (const t of dateTexts) {
    const g = dateGroups(t);
    if (g[1] >= 1 && g[1] <= 12) months.push(g[1]);
    if (g[2] !== undefined) {
      const y = g[2] < 100 ? 2000 + g[2] : g[2];
      if (y >= 2015 && y <= 2045) years.push(y);
    }
  }
  // Short header tokens like "2s" are often the year written as "-25" next to the month.
  const headerYears = headerText
    .split(/\s+/)
    .filter((tok) => tok.length <= 5 && /\d/.test(tok))
    .flatMap((tok) => dateGroups(tok))
    .map((y) => (y < 100 ? 2000 + y : y))
    .filter((y) => Math.abs(y - now.getFullYear()) <= 3);
  if (!yearMatch && headerYears.length) years.push(...headerYears, ...headerYears);
  const eq = (a: number, b: number) => a === b;
  return {
    month: monthIdx >= 0 ? monthIdx + 1 : (mode(months, eq)?.value ?? now.getMonth() + 1),
    year: yearMatch ? Number(yearMatch[0]) : (mode(years, eq)?.value ?? now.getFullYear()),
  };
}

// Meter readings never go down: keep the heaviest non-decreasing chain of reads and rebuild the rest from it.
function resolveMeterColumn(prevReads: Read[][], presReads: Read[][], diffReads: (number | null)[], maxStepPerRow: number) {
  const n = presReads.length;
  const all = [...prevReads.flat(), ...presReads.flat()];
  const weight = (v: number) => all.filter((r) => near(r.v, v)).reduce((s, r) => s + r.w, 0);
  const pick = (cands: Read[]) => (cands.length ? [...cands].sort((a, b) => weight(b.v) - weight(a.v))[0].v : null);
  const seq: (number | null)[] = [];
  for (let i = 0; i < n; i++) seq.push(pick(prevReads[i]), pick(presReads[i]));
  const known = seq.map((v, pos) => ({ v, pos })).filter((k): k is { v: number; pos: number } => k.v !== null);

  // A change of reading must be earned: noisy decimals (.12 < .32 < .92) shouldn't chain as fake increases.
  const changeCost = (a: number, b: number, rowA: number, rowB: number) => {
    if (near(a, b)) return 0;
    for (let r = rowA; r <= rowB; r++) if (diffReads[r] !== null && near(diffReads[r]!, round2(b - a))) return 0.3;
    return Math.abs(b - a) < 1 ? 1.5 : 0.4;
  };
  const best = known.map((k) => weight(k.v));
  const from = known.map(() => -1);
  for (let j = 0; j < known.length; j++) {
    for (let i = 0; i < j; i++) {
      const rowI = Math.floor(known[i].pos / 2);
      const rowJ = Math.floor(known[j].pos / 2);
      const step = known[j].v - known[i].v;
      if (step < -EPS || step > maxStepPerRow * Math.max(1, rowJ - rowI)) continue;
      const score = best[i] + weight(known[j].v) - changeCost(known[i].v, known[j].v, rowI, rowJ);
      if (score > best[j]) {
        best[j] = score;
        from[j] = i;
      }
    }
  }
  const kept = new Map<number, number>();
  let end = best.length ? best.indexOf(Math.max(...best)) : -1;
  while (end !== -1) {
    kept.set(known[end].pos, known[end].v);
    end = from[end];
  }

  const filled: (number | null)[] = Array(seq.length).fill(null);
  const guessed = new Set<number>();
  const keptPos = [...kept.keys()].sort((a, b) => a - b);
  for (let p = 0; p < seq.length && keptPos.length > 0; p++) {
    const before = [...keptPos].reverse().find((k) => k <= p);
    const after = keptPos.find((k) => k >= p);
    if (before === undefined) filled[p] = kept.get(after!)!;
    else if (after === undefined) filled[p] = kept.get(before)!;
    else {
      const a = kept.get(before)!;
      const b = kept.get(after)!;
      if (near(a, b)) filled[p] = a;
      else {
        let stepRow = -1;
        for (let r = Math.floor(before / 2); r <= Math.floor(after / 2); r++) {
          const d = diffReads[r];
          if (2 * r + 1 > before && 2 * r <= after && d !== null && d !== undefined && near(d, round2(b - a))) stepRow = r;
        }
        const confirmed = stepRow !== -1;
        if (!confirmed) stepRow = after % 2 === 1 ? Math.floor(after / 2) : Math.floor(after / 2) - 1;
        filled[p] = p >= 2 * stepRow + 1 ? b : a;
        if (!confirmed) guessed.add(p);
      }
    }
  }

  const prev: CellResult[] = [];
  const pres: CellResult[] = [];
  const diff: CellResult[] = [];
  const flagFor = (pos: number, value: number | null): CellFlag | undefined => {
    if (value === null || guessed.has(pos)) return 'check';
    const read = seq[pos];
    return read !== null && near(read, value) ? undefined : 'fixed';
  };
  for (let i = 0; i < n; i++) {
    let q = filled[2 * i];
    const p = filled[2 * i + 1];
    let qFlag = flagFor(2 * i, q);
    const last = i > 0 ? pres[i - 1].value : null;
    if (last !== null && (q === null || !near(q, last))) {
      q = last;
      qFlag = 'fixed';
    }
    const d = p !== null && q !== null ? round2(p - q) : null;
    const dr = diffReads[i];
    let pFlag = flagFor(2 * i + 1, p);
    // A written difference that disagrees with the readings means one of them is wrong: ask the user.
    if (!pFlag && d !== null && dr !== null && dr !== undefined && !near(dr, d)) pFlag = 'check';
    prev.push({ value: q, flag: qFlag });
    pres.push({ value: p, flag: pFlag });
    diff.push({ value: d, flag: d === null ? 'check' : dr !== null && near(dr, d) ? undefined : 'fixed' });
  }
  return { prev, pres, diff, readCount: kept.size };
}

export interface ParseOptions {
  skewRadians?: number;
  now?: Date;
}

export interface LogSheetAnalysis {
  draft: LogSheetDraft;
  readRatio: number;
}

type ReadField = NumericLogField;

export function analyzeLogSheet(words: OcrWord[], options: ParseOptions = {}): LogSheetAnalysis | null {
  const { skewRadians = 0, now = new Date() } = options;
  const cos = Math.cos(-skewRadians);
  const sin = Math.sin(-skewRadians);
  const toks: Tok[] = words
    .filter((w) => w.text.trim())
    .map((w) => {
      const x = w.left + w.width / 2;
      const y = w.top + w.height / 2;
      const text = w.text.trim();
      return { text, cx: x * cos - y * sin, cy: x * sin + y * cos, w: w.width, h: w.height, num: parseHandwrittenNumber(text) };
    });

  const bigs = toks.filter((t) => t.num && t.num.value >= 100 && !isDateLike(t.text));
  if (bigs.length < 4) return null;
  const magnitudes = cluster1d(bigs, (t) => Math.log10(t.num!.value), 0.12)
    .filter((c) => c.length >= 2)
    .sort((a, b) => b.length - a.length)
    .slice(0, 2)
    .map((c) => median(c.map((t) => t.num!.value)))
    .sort((a, b) => a - b);
  if (magnitudes.length === 0) return null;
  const refs: Partial<Record<MeterKind, number>> = magnitudes.length === 2 ? { rh: magnitudes[0], kwh: magnitudes[1] } : { rh: magnitudes[0] };

  const meterToks: Record<MeterKind, { t: Tok; fit: MeterFit }[]> = { rh: [], kwh: [] };
  const small: Tok[] = [];
  const dateToks: Tok[] = [];
  const textToks: Tok[] = [];
  const ambiguous: { t: Tok; fits: { k: MeterKind; fit: MeterFit }[] }[] = [];
  for (const t of toks) {
    if (!t.num) {
      textToks.push(t);
      continue;
    }
    if (isDateLike(t.text)) {
      dateToks.push(t);
      continue;
    }
    const fits = (Object.keys(refs) as MeterKind[])
      .map((k) => ({ k, fit: fitMeter(t.num!, refs[k]!) }))
      .filter((c): c is { k: MeterKind; fit: MeterFit } => c.fit !== null)
      .sort((a, b) => Math.abs(Math.log10(a.fit.v / refs[a.k]!)) - Math.abs(Math.log10(b.fit.v / refs[b.k]!)) || b.fit.penalty - a.fit.penalty);
    if (fits.length > 1 && !t.num.digits.includes('.') && t.num.value >= 10) ambiguous.push({ t, fits });
    else if (fits.length && t.num.value >= 10) meterToks[fits[0].k].push({ t, fit: fits[0].fit });
    else small.push(t);
  }
  // A token that fits both scales goes to the meter whose columns it actually sits in.
  const columnX = (k: MeterKind) => median(meterToks[k].map((m) => m.t.cx));
  for (const { t, fits } of ambiguous) {
    const scored = fits.filter((f) => meterToks[f.k].length > 0).sort((a, b) => Math.abs(columnX(a.k) - t.cx) - Math.abs(columnX(b.k) - t.cx));
    const pick = scored[0] ?? fits[0];
    meterToks[pick.k].push({ t, fit: pick.fit });
  }

  const wordW = median(toks.map((t) => t.w));
  const anchors: Record<MeterKind, number[]> = {
    rh: splitColumns(meterToks.rh.map((m) => m.t.cx), wordW * 0.6),
    kwh: splitColumns(meterToks.kwh.map((m) => m.t.cx), wordW * 0.6),
  };
  const lattice = buildLattice([...meterToks.rh.map((m) => m.t), ...meterToks.kwh.map((m) => m.t), ...dateToks]);
  if (!lattice) return null;
  const rowOf = (t: Tok) => lattice.indexOf(t.cy);
  const firstRow = 0;
  const n = lattice.count;
  const inRange = (i: number) => i >= firstRow && i < n;

  const fields: ReadField[] = ['rhPresent', 'rhPrevious', 'rhDiff', 'kwhPresent', 'kwhPrevious', 'kwhDiff', 'diesel', 'maintenance', 'cost'];
  const reads = Object.fromEntries(fields.map((f) => [f, Array.from({ length: n }, () => [] as Read[])])) as Record<ReadField, Read[][]>;

  (Object.keys(meterToks) as MeterKind[]).forEach((k) => {
    const [a, b] = anchors[k];
    const cleanDecimals = meterToks[k].filter((m) => m.fit.penalty === 1).map((m) => m.fit.decimals);
    const modalDecimals = mode(cleanDecimals, (x, y) => x === y)?.value ?? 0;
    for (const { t, fit } of meterToks[k]) {
      const i = rowOf(t);
      if (!inRange(i)) continue;
      const isPresent = b === undefined || Math.abs(t.cx - a) <= Math.abs(t.cx - b);
      const field: ReadField = k === 'rh' ? (isPresent ? 'rhPresent' : 'rhPrevious') : isPresent ? 'kwhPresent' : 'kwhPrevious';
      const w = readWeight(t.num!) * fit.penalty * (fit.decimals < modalDecimals ? 0.3 : 1);
      reads[field][i].push({ v: fit.v, w });
    }
  });

  const rhLeft = anchors.rh.length ? Math.min(...anchors.rh) : 0;
  const rhRight = anchors.rh.length ? Math.max(...anchors.rh) : 0;
  const kwhLeft = anchors.kwh.length ? Math.min(...anchors.kwh) : Infinity;
  const kwhRight = anchors.kwh.length ? Math.max(...anchors.kwh) : rhRight;
  const colPitch = anchors.rh.length === 2 ? anchors.rh[1] - anchors.rh[0] : wordW * 2;
  const tailStart = kwhRight + colPitch * 0.3;
  const smallCols = cluster1d(small.filter((t) => t.cx > tailStart), (t) => t.cx, colPitch * 0.35)
    .filter((c) => c.length >= 2)
    .map((c) => median(c.map((t) => t.cx)));
  const tailFields: ReadField[] = ['kwhDiff', 'diesel', 'maintenance', 'cost'];
  const lastSmallX = smallCols.length ? smallCols[smallCols.length - 1] : kwhRight;

  for (const t of small) {
    const i = rowOf(t);
    if (!inRange(i)) continue;
    if (t.cx < rhLeft - colPitch * 0.4) dateToks.push(t);
    else if (t.cx > rhRight && t.cx < kwhLeft) reads.rhDiff[i].push({ v: t.num!.value, w: readWeight(t.num!) });
    else if (t.cx > tailStart && smallCols.length) {
      let c = 0;
      for (let j = 1; j < smallCols.length; j++) if (Math.abs(smallCols[j] - t.cx) < Math.abs(smallCols[c] - t.cx)) c = j;
      if (c < tailFields.length) reads[tailFields[c]][i].push({ v: t.num!.value, w: readWeight(t.num!) });
    }
  }

  const remarks: string[][] = Array.from({ length: n }, () => []);
  for (const t of textToks) {
    const i = rowOf(t);
    if (inRange(i) && t.cx > lastSmallX + colPitch * 0.3) remarks[i].push(t.text);
  }

  const consensus = (cands: Read[]) => {
    let best: Read | null = null;
    let bestW = 0;
    for (const c of cands) {
      const w = cands.filter((o) => near(o.v, c.v)).reduce((s, o) => s + o.w, 0);
      if (w > bestW) [best, bestW] = [c, w];
    }
    return best?.v ?? null;
  };
  const headerText = toks.filter((t) => t.cy < lattice.top).map((t) => t.text).join(' ');
  const dateTexts = dateToks.filter((t) => inRange(rowOf(t))).map((t) => t.text);
  const { year, month } = detectMonth(headerText, dateTexts, now);
  const maxDay = daysInMonth(year, month);

  const parsedDays: (number | null)[] = Array(n).fill(null);
  for (const t of dateToks) {
    const i = rowOf(t);
    const d = dateGroups(t.text)[0];
    if (inRange(i) && d >= 1 && d <= maxDay && parsedDays[i] === null) parsedDays[i] = d;
  }
  const offsets = parsedDays.map((d, i) => (d === null ? null : d - i)).filter((o): o is number => o !== null);
  const startVote = mode(offsets, (a, b) => a === b);
  const startDay = startVote && startVote.count >= 2 ? startVote.value : 1;

  const meters = METER_GROUPS.map((g, gi) =>
    resolveMeterColumn(reads[g.previous], reads[g.present], reads[g.diff].map(consensus), (gi === 0 ? refs.rh ?? 0 : refs.kwh ?? 0) * 0.02),
  );

  // Blank benefit/maintenance cells are almost always zero on these sheets; filled values are marked.
  const fillable = (['diesel', 'maintenance'] as const).map((f) => {
    const all = reads[f].flat().map((r) => r.v);
    const m = mode(all, near);
    if (all.length === 0) return { f, fill: 0 };
    return { f, fill: m && m.count / all.length >= 0.7 ? m.value : null };
  });

  const rows: LogRow[] = [];
  for (let i = 0; i < n; i++) {
    const flags: LogRow['flags'] = {};
    const day = startDay + i;
    if (!startVote || startVote.count < 2) flags.date = 'check';
    else if (parsedDays[i] !== day) flags.date = 'fixed';
    const row: LogRow = {
      id: newRowId(),
      date: day <= maxDay ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null,
      rhPresent: null,
      rhPrevious: null,
      rhDiff: null,
      kwhPresent: null,
      kwhPrevious: null,
      kwhDiff: null,
      diesel: null,
      maintenance: null,
      cost: null,
      remarks: remarks[i].join(' '),
      flags,
    };
    METER_GROUPS.forEach((g, gi) => {
      const m = meters[gi];
      const cells: [ReadField, CellResult][] = [
        [g.previous, m.prev[i]],
        [g.present, m.pres[i]],
        [g.diff, m.diff[i]],
      ];
      for (const [f, c] of cells) {
        row[f] = c.value;
        if (c.flag) flags[f] = c.flag;
      }
    });
    for (const { f, fill } of fillable) {
      const v = consensus(reads[f][i]);
      row[f] = v ?? fill;
      if (v === null && fill !== null) flags[f] = 'fixed';
    }
    row.cost = consensus(reads.cost[i]);
    rows.push(row);
  }

  const readCells = meters.reduce((s, m) => s + m.readCount, 0);
  return {
    draft: { title: 'Log sheet', month: `${year}-${String(month).padStart(2, '0')}`, rows },
    readRatio: readCells / Math.max(1, n * 2 * meters.length),
  };
}

export function countFlags(rows: LogRow[], flag: CellFlag): number {
  return rows.reduce((n, r) => n + Object.values(r.flags).filter((f) => f === flag).length, 0);
}

export interface StructuredCellRow {
  date?: string | null;
  rhPresent?: string | number | null;
  rhPrevious?: string | number | null;
  rhDiff?: string | number | null;
  kwhPresent?: string | number | null;
  kwhPrevious?: string | number | null;
  kwhDiff?: string | number | null;
  diesel?: string | number | null;
  maintenance?: string | number | null;
  cost?: string | number | null;
  remarks?: string | null;
  extra?: Record<string, string | null>;
}

const toNum = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? round2(v) : null;
  const n = parseHandwrittenNumber(v);
  return n ? round2(n.value) : null;
};

// Runs a table read by a vision model through the same sheet rules as the on-device path.
export function resolveStructuredSheet(
  input: StructuredCellRow[],
  headerText: string,
  now: Date = new Date(),
  customColumns: Pick<CustomColumn, 'id' | 'kind'>[] = [],
): LogSheetDraft | null {
  if (input.length === 0) return null;
  const { year, month } = detectMonth(headerText, input.map((r) => r.date ?? '').filter(Boolean), now);
  const maxDay = daysInMonth(year, month);
  const days = input.map((r) => {
    const d = r.date ? dateGroups(r.date)[0] : undefined;
    return d && d >= 1 && d <= maxDay ? d : null;
  });
  const offsets = days.map((d, i) => (d === null ? null : d - i)).filter((o): o is number => o !== null);
  const startVote = mode(offsets, (a, b) => a === b);
  const startDay = startVote?.value ?? 1;

  const meters = METER_GROUPS.map((g) => {
    const vals = input.flatMap((r) => [toNum(r[g.present]), toNum(r[g.previous])]).filter((v): v is number => v !== null);
    const ref = median(vals);
    const reads = (f: 'present' | 'previous') =>
      input.map((r) => {
        const v = toNum(r[g[f]]);
        return v === null ? [] : [{ v, w: 1 }];
      });
    return resolveMeterColumn(reads('previous'), reads('present'), input.map((r) => toNum(r[g.diff])), Math.max(ref * 0.02, 1));
  });

  const numberColumns = new Set(customColumns.filter((c) => c.kind === 'number').map((c) => c.id));
  const rows: LogRow[] = input.map((r, i) => {
    const flags: LogRow['flags'] = {};
    const day = startDay + i;
    if (days[i] !== day) flags.date = days[i] === null ? 'fixed' : 'check';
    const row: LogRow = {
      id: newRowId(),
      date: day <= maxDay ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null,
      rhPresent: null,
      rhPrevious: null,
      rhDiff: null,
      kwhPresent: null,
      kwhPrevious: null,
      kwhDiff: null,
      diesel: toNum(r.diesel),
      maintenance: toNum(r.maintenance),
      cost: toNum(r.cost),
      remarks: (r.remarks ?? '').trim(),
      flags,
    };
    if (r.extra) {
      row.extra = Object.fromEntries(
        Object.entries(r.extra).map(([id, v]) => [id, numberColumns.has(id) ? toNum(v) : v]),
      );
    }
    METER_GROUPS.forEach((g, gi) => {
      const m = meters[gi];
      const cells: [NumericLogField, CellResult][] = [
        [g.previous, m.prev[i]],
        [g.present, m.pres[i]],
        [g.diff, m.diff[i]],
      ];
      for (const [f, c] of cells) {
        row[f] = c.value;
        if (c.flag) flags[f] = c.flag;
      }
    });
    return row;
  });
  return { title: 'Log sheet', month: `${year}-${String(month).padStart(2, '0')}`, rows };
}
