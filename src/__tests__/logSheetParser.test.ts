import { LogRow } from '../lib/logSheet';
import { analyzeLogSheet, OcrWord, parseHandwrittenNumber } from '../lib/logSheetParser';
import fixture from './fixtures/logSheetJune2025.json';

describe('parseHandwrittenNumber', () => {
  const val = (t: string) => parseHandwrittenNumber(t)?.value ?? null;

  it('reads clean numbers', () => {
    expect(val('4460.5')).toBe(4460.5);
    expect(val('44525.92')).toBe(44525.92);
    expect(val('0')).toBe(0);
    expect(val('0.1')).toBe(0.1);
  });

  it('maps handwriting look-alikes to digits', () => {
    expect(val('446o.5')).toBe(4460.5);
    expect(val('4ybo-s')).toBe(4460.5);
    expect(val('44b0.5')).toBe(4460.5);
    expect(val('o')).toBe(0);
    expect(val('S')).toBe(5);
  });

  it('strips comma thousands separators', () => {
    expect(val('1,500')).toBe(1500);
    expect(val('4,460')).toBe(4460);
    expect(val('1,234,567')).toBe(1234567);
    expect(val('1,50,000')).toBe(150000);
    expect(val('l,5OO')).toBe(1500);
  });

  it('keeps a comma before one or two digits as a decimal', () => {
    expect(val('4,5')).toBe(4.5);
    expect(val('4460,75')).toBe(4460.75);
    expect(val('1,500.5')).toBe(1500.5);
  });

  it('treats a dash as the decimal point', () => {
    expect(val('4460-5')).toBe(4460.5);
    expect(val('44525-92')).toBe(44525.92);
  });

  it('marks substituted reads', () => {
    expect(parseHandwrittenNumber('4460.5')).toMatchObject({ value: 4460.5, substituted: false, subs: 0 });
    expect(parseHandwrittenNumber('446o.5')?.substituted).toBe(false);
    const r = parseHandwrittenNumber('4ybo-s');
    expect(r?.substituted).toBe(true);
    expect(r?.subs).toBe(3);
  });

  it('rejects words', () => {
    for (const w of ['Present', 'Remarks', 'Previous', 'Maintenance', 'Benefit', 'R/H', 'Date', '', '   ', '-']) {
      expect(val(w)).toBeNull();
    }
  });
});

// Synthetic sheet: columns at x = 60 + col*130, rows at y = 200 + row*60.
const COLS = ['date', 'rhPresent', 'rhPrevious', 'rhDiff', 'kwhPresent', 'kwhPrevious', 'kwhDiff', 'diesel', 'maintenance', 'cost', 'remarks'] as const;
type Col = (typeof COLS)[number];
const colX = (c: Col) => 60 + COLS.indexOf(c) * 130;
const rowY = (r: number) => 200 + r * 60;
const word = (text: string, x: number, y: number): OcrWord => ({ text, left: x, top: y, width: 100, height: 30 });

const HEADER = 'Date Present R/H Previous R/H Diff Present Previous Diff Benefit Maintenance Cost Remarks'.split(' ');

interface TruthRow {
  date: string;
  rhPresent: number;
  rhPrevious: number;
  rhDiff: number;
  kwhPresent: number;
  kwhPrevious: number;
  kwhDiff: number;
  diesel: number;
  maintenance: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

// 10 days of June 2025: R/H steps 4460.5 -> 4460.6 on day 7, kWh grows `kwhStep` a day.
function buildTruth(kwhStep = 1.75): TruthRow[] {
  const out: TruthRow[] = [];
  for (let i = 0; i < 10; i++) {
    const rhPrevious = i <= 6 ? 4460.5 : 4460.6;
    const rhPresent = i < 6 ? 4460.5 : 4460.6;
    const kwhPrevious = r2(44525.92 + kwhStep * i);
    const kwhPresent = r2(kwhPrevious + kwhStep);
    out.push({
      date: `2025-06-${String(i + 1).padStart(2, '0')}`,
      rhPresent,
      rhPrevious,
      rhDiff: r2(rhPresent - rhPrevious),
      kwhPresent,
      kwhPrevious,
      kwhDiff: r2(kwhPresent - kwhPrevious),
      diesel: 0,
      maintenance: 0,
    });
  }
  return out;
}

const fmt = (n: number) => String(n);

function cellText(t: TruthRow, c: Col): string | null {
  if (c === 'date') return `${t.date.slice(8)}-${t.date.slice(5, 7)}-${t.date.slice(2, 4)}`;
  if (c === 'cost' || c === 'remarks') return null;
  return fmt(t[c]);
}

interface Cell {
  row: number;
  col: Col;
  word: OcrWord;
}

function buildCells(truth: TruthRow[]): Cell[] {
  const cells: Cell[] = [];
  truth.forEach((t, r) => {
    for (const c of COLS) {
      const text = cellText(t, c);
      if (text !== null) cells.push({ row: r, col: c, word: word(text, colX(c), rowY(r)) });
    }
  });
  return cells;
}

const headerWords = (): OcrWord[] => HEADER.map((h, i) => word(h, 60 + i * 95, 140));

const NOW = new Date('2025-06-30');

function analyze(words: OcrWord[]) {
  const res = analyzeLogSheet(words, { skewRadians: 0, now: NOW });
  expect(res).not.toBeNull();
  return res!;
}

const METER_FIELDS = ['rhPresent', 'rhPrevious', 'rhDiff', 'kwhPresent', 'kwhPrevious', 'kwhDiff'] as const;

function expectMeters(rows: LogRow[], truth: TruthRow[]) {
  expect(rows).toHaveLength(truth.length);
  truth.forEach((t, i) => {
    for (const f of METER_FIELDS) expect({ i, f, v: rows[i][f] }).toEqual({ i, f, v: t[f] });
  });
}

describe('analyzeLogSheet on a clean synthetic sheet', () => {
  const truth = buildTruth();
  const words = buildCells(truth).map((c) => c.word);

  it('reads days sequentially', () => {
    const { draft } = analyze(words);
    expect(draft.rows.map((r) => r.date?.slice(8))).toEqual(truth.map((t) => t.date.slice(8)));
  });

  it('reads meter columns exactly with consistent diffs and chaining', () => {
    const { draft, readRatio } = analyze(words);
    expectMeters(draft.rows, truth);
    draft.rows.forEach((r, i) => {
      expect(r.rhDiff).toBe(r2(r.rhPresent! - r.rhPrevious!));
      expect(r.kwhDiff).toBe(r2(r.kwhPresent! - r.kwhPrevious!));
      if (i > 0) {
        expect(r.rhPrevious).toBe(draft.rows[i - 1].rhPresent);
        expect(r.kwhPrevious).toBe(draft.rows[i - 1].kwhPresent);
      }
    });
    expect(readRatio).toBe(1);
  });

  it('handles the R/H step change', () => {
    const { draft } = analyze(words);
    const step = draft.rows[6];
    expect([step.rhPrevious, step.rhPresent, step.rhDiff]).toEqual([4460.5, 4460.6, 0.1]);
    expect(draft.rows[5].rhDiff).toBe(0);
    expect(draft.rows[7].rhDiff).toBe(0);
  });

  it('reads benefit and maintenance and leaves clean cells unflagged', () => {
    const { draft } = analyze(words);
    for (const r of draft.rows) {
      expect(r.diesel).toBe(0);
      expect(r.maintenance).toBe(0);
      expect(r.flags).toEqual({});
    }
  });

  it('detects the month from the dates', () => {
    expect(analyze(words).draft.month).toBe('2025-06');
  });

  // Bug: MONTH_PATTERNS /mar/ matches the "Remarks" column header, so a sheet with that header is read as March.
  it('detects the month when the header row includes "Remarks"', () => {
    const { draft } = analyze([...headerWords(), ...words]);
    expect(draft.month).toBe('2025-06');
    expect(draft.rows[0].date).toBe('2025-06-01');
  });

  it('ignores the header row when reading values', () => {
    const { draft } = analyze([...headerWords(), ...words]);
    expectMeters(draft.rows, truth);
    expect(draft.rows.map((r) => r.date?.slice(8))).toEqual(truth.map((t) => t.date.slice(8)));
  });
});

// Deterministic PRNG so the degradation is reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const LOOKALIKE: Record<string, string> = { '0': 'o', '4': 'y', '5': 's', '6': 'b', '2': 'z', '9': 'g', '1': 'l', '8': 'B' };

function corrupt(text: string, rand: () => number): string {
  const idx = [...text].map((ch, i) => (LOOKALIKE[ch] ? i : -1)).filter((i) => i >= 0);
  if (idx.length === 0) return text;
  const at = idx[Math.floor(rand() * idx.length)];
  return text.slice(0, at) + LOOKALIKE[text[at]] + text.slice(at + 1);
}

// Defaults to a constant kWh column, like the real sheets.
function degrade(seed: number, kwhStep = 0) {
  const truth = buildTruth(kwhStep);
  const cells = buildCells(truth);
  const rand = rng(seed);
  const dropped = new Set<Cell>();
  // Each meter value is written twice (present, next row's previous): drop at most one of the pair.
  for (let r = 0; r < truth.length - 1; r++) {
    for (const [pres, prev] of [['rhPresent', 'rhPrevious'], ['kwhPresent', 'kwhPrevious']] as const) {
      const a = cells.find((c) => c.row === r && c.col === pres)!;
      const b = cells.find((c) => c.row === r + 1 && c.col === prev)!;
      const x = rand();
      if (x < 0.25) dropped.add(a);
      else if (x < 0.5) dropped.add(b);
    }
  }
  for (const c of cells) {
    if (['rhDiff', 'kwhDiff', 'diesel', 'maintenance', 'date'].includes(c.col) && rand() < 0.3) dropped.add(c);
  }
  const words: OcrWord[] = [];
  for (const c of cells) {
    if (dropped.has(c)) continue;
    let text = c.word.text;
    if (c.col !== 'date' && rand() < 0.3) text = corrupt(text, rand);
    if ((c.col === 'kwhPresent' || c.col === 'kwhPrevious') && rand() < 0.3) text = text.replace('.', '');
    words.push({ ...c.word, text });
  }
  return { truth, cells, dropped, words, dropRatio: dropped.size / cells.length };
}

describe('analyzeLogSheet on a degraded synthetic sheet', () => {
  const seeds = [1, 2, 3, 4, 5];

  it.each(seeds)('drops around 30%% of words (seed %i)', (seed) => {
    const { dropRatio } = degrade(seed);
    expect(dropRatio).toBeGreaterThan(0.2);
    expect(dropRatio).toBeLessThan(0.4);
  });

  it.each(seeds)('restores meter columns via smart fill (seed %i)', (seed) => {
    const { truth, words } = degrade(seed);
    const { draft } = analyze(words);
    expectMeters(draft.rows, truth);
    expect(draft.month).toBe('2025-06');
    expect(draft.rows.map((r) => r.date)).toEqual(truth.map((t) => t.date));
  });

  it.each(seeds)('flags filled cells (seed %i)', (seed) => {
    const { dropped, words } = degrade(seed);
    const { draft } = analyze(words);
    for (const c of dropped) {
      const flag = draft.rows[c.row].flags[c.col as keyof LogRow['flags']];
      // A dropped diff that equals the recomputed value is still flagged, since it was not read.
      expect({ row: c.row, col: c.col, flag: ['fixed', 'check'].includes(flag ?? '') }).toEqual({ row: c.row, col: c.col, flag: true });
    }
  });

  it('fills blank benefit and maintenance cells with zero', () => {
    const { draft } = analyze(degrade(1).words);
    for (const r of draft.rows) {
      expect(r.diesel).toBe(0);
      expect(r.maintenance).toBe(0);
    }
  });

  it('restores dropped decimal points in kWh cells', () => {
    const truth = buildTruth();
    const words = buildCells(truth).map((c) =>
      c.col === 'kwhPrevious' && c.row % 2 === 0 ? { ...c.word, text: c.word.text.replace('.', '') } : c.word,
    );
    expect(words.some((w) => w.text === '4452592')).toBe(true);
    expectMeters(analyze(words).draft.rows, truth);
  });

  // Bug: a lone read of a changed value scores weight 1 minus change cost 1.5, so when its diff cell
  // is also missing the value can't be recovered, so it must at least be flagged for review.
  it('never silently gets a rising kWh column wrong with ~30% of words dropped', () => {
    for (const seed of seeds) {
      const { truth, words } = degrade(seed, 1.75);
      const rows = analyze(words).draft.rows;
      truth.forEach((t, i) => {
        for (const f of METER_FIELDS) {
          const correct = rows[i][f] !== null && Math.abs(rows[i][f]! - t[f]) < 0.005;
          expect({ i, f, ok: correct || !!rows[i].flags[f] }).toEqual({ i, f, ok: true });
        }
      });
    }
  });

  // Bug: kWh is ~10x R/H, so "4459767" (44597.67) also fits R/H as 4459.767; the column position is
  // ignored, the token lands in R/H, and the R/H present/previous anchors split on the wrong gap.
  it('keeps a decimal-less kWh read in the kWh column when it also fits the R/H scale', () => {
    const truth = buildTruth(10.25);
    const words = buildCells(truth).map((c) =>
      c.col === 'kwhPresent' && c.row === 6 ? { ...c.word, text: c.word.text.replace('.', '') } : c.word,
    );
    expect(words.some((w) => w.text === '4459767')).toBe(true);
    expectMeters(analyze(words).draft.rows, truth);
  });
});

describe('analyzeLogSheet on the June 2025 photo', () => {
  const data = fixture as { skewRadians: number; words: OcrWord[] };
  const FIELDS = ['date', 'rhPresent', 'rhPrevious', 'rhDiff', 'kwhPresent', 'kwhPrevious', 'kwhDiff', 'diesel', 'maintenance'] as const;

  const truth = Array.from({ length: 26 }, (_, i) => {
    const day = i + 1;
    const rhPrevious = day <= 20 ? 4460.5 : 4460.6;
    const rhPresent = day < 20 ? 4460.5 : 4460.6;
    return {
      date: `2025-06-${String(day).padStart(2, '0')}`,
      rhPresent,
      rhPrevious,
      rhDiff: r2(rhPresent - rhPrevious),
      kwhPresent: 44525.92,
      kwhPrevious: 44525.92,
      kwhDiff: 0,
      diesel: 0,
      maintenance: 0,
    };
  });

  const res = analyzeLogSheet(data.words, { skewRadians: data.skewRadians, now: new Date('2025-06-30') });

  it('parses the sheet and detects June 2025', () => {
    expect(res).not.toBeNull();
    expect(res!.draft.month).toBe('2025-06');
  });

  it('reaches the cell accuracy target', () => {
    const rows = res?.draft.rows ?? [];
    let correct = 0;
    const misses: string[] = [];
    for (const t of truth) {
      const r = rows.find((x) => x.date === t.date);
      for (const f of FIELDS) {
        if (r && r[f] === t[f]) correct++;
        else misses.push(`${t.date.slice(8)}.${f}=${r ? r[f] : 'missing row'}`);
      }
    }
    const accuracy = correct / (truth.length * FIELDS.length);
    console.log(
      `logSheet June 2025 accuracy: ${(accuracy * 100).toFixed(1)}% (${correct}/${truth.length * FIELDS.length}), rows=${rows.length}` +
        (misses.length ? `\nmisses: ${misses.join(', ')}` : ''),
    );
    expect(accuracy).toBeGreaterThanOrEqual(0.8);
  });
});
