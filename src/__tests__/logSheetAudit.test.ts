import { computeLogTotals, emptyLogRow, LogRow, LogSheet, parseLogNumber, round2, withRecomputedDiffs } from '../lib/logSheet';
import { parseHandwrittenNumber } from '../lib/logSheetParser';
import { appendScannedRows } from '../lib/logSheetMerge';
import { mergeSheets } from '../lib/logSheetMergeSheets';
import { buildAllLogSheetsCsv, buildLogSheetCsv, formatCsvNumber } from '../lib/logSheetExport';
import { combinePageRows } from '../lib/batchCombine';

const row = (over: Partial<LogRow>): LogRow => ({ ...emptyLogRow(), ...over });
const sheet = (rows: LogRow[], over: Partial<LogSheet> = {}): LogSheet => ({
  id: 's', title: 'S', month: '2026-03', rows, createdAt: 1, updatedAt: 1, ...over,
});

describe('round2', () => {
  it('rounds half up for positive and negative values', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(44525.92 - 44500.1)).toBe(25.82);
  });
});

describe('parseLogNumber', () => {
  it('rejects hex, binary, octal and exponent literals', () => {
    expect(parseLogNumber('0x10')).toBeUndefined();
    expect(parseLogNumber('0b11')).toBeUndefined();
    expect(parseLogNumber('0o7')).toBeUndefined();
    expect(parseLogNumber('1e3')).toBeUndefined();
    expect(parseLogNumber('Infinity')).toBeUndefined();
  });
  it('accepts signs and plain decimals', () => {
    expect(parseLogNumber('-5')).toBe(-5);
    expect(parseLogNumber('+5.5')).toBe(5.5);
    expect(parseLogNumber('.5')).toBe(0.5);
    expect(parseLogNumber('5.')).toBe(5);
    expect(parseLogNumber('0')).toBe(0);
  });
});

describe('parseHandwrittenNumber', () => {
  it('reads letter O as zero and thousand separators', () => {
    expect(parseHandwrittenNumber('44O5')?.value).toBe(4405);
    expect(parseHandwrittenNumber('1,234')?.value).toBe(1234);
    expect(parseHandwrittenNumber('1,234.56')?.value).toBe(1234.56);
    expect(parseHandwrittenNumber('44525.92')?.value).toBe(44525.92);
    expect(parseHandwrittenNumber('44525,92')?.value).toBe(44525.92);
  });
  it('returns null for non-numeric text and empty cells', () => {
    expect(parseHandwrittenNumber('')).toBeNull();
    expect(parseHandwrittenNumber('xx')).toBeNull();
    expect(parseHandwrittenNumber('--')).toBeNull();
  });
});

describe('consumption between readings', () => {
  it('difference is present minus previous with no float drift', () => {
    const r = withRecomputedDiffs(row({ rhPresent: 44525.92, rhPrevious: 44500.1, kwhPresent: 10.3, kwhPrevious: 10.1 }));
    expect(r.rhDiff).toBe(25.82);
    expect(r.kwhDiff).toBe(0.2);
  });
  it('missing reading yields null, not zero or NaN', () => {
    const r = withRecomputedDiffs(row({ rhPresent: 5, rhPrevious: null }));
    expect(r.rhDiff).toBeNull();
  });
  it('a meter reset keeps the sign visible rather than hiding it', () => {
    expect(withRecomputedDiffs(row({ rhPresent: 10, rhPrevious: 99990 })).rhDiff).toBe(-99980);
  });
  it('totals ignore blanks and sum rounded', () => {
    const rows = [row({ rhDiff: 0.1, cost: 10.1 }), row({ rhDiff: 0.2, cost: 0.2 }), row({})];
    const t = computeLogTotals(rows);
    expect(t.rhRun).toBe(0.3);
    expect(t.cost).toBe(10.3);
    expect(t.diesel).toBe(0);
  });
});

describe('appending and merging', () => {
  const d = (day: number) => `2026-03-${String(day).padStart(2, '0')}`;
  it('chains the first appended row to the previous present reading', () => {
    const base = [row({ date: d(1), rhPresent: 100, rhPrevious: 90, rhDiff: 10 })];
    const incoming = [row({ date: d(2), rhPresent: 112, rhPrevious: 95, rhDiff: 17 })];
    const out = appendScannedRows(base, incoming).rows;
    expect(out[1].rhPrevious).toBe(100);
    expect(out[1].rhDiff).toBe(12);
    expect(out[1].flags.rhPrevious).toBe('check');
  });
  it('counts duplicate dates and does not double count their values', () => {
    const base = [row({ date: d(1), cost: 50 })];
    const r = appendScannedRows(base, [row({ date: d(1), cost: 50 }), row({ date: d(2), cost: 5 })]);
    expect(r.duplicates).toBe(1);
    expect(r.added).toBe(1);
    expect(computeLogTotals(r.rows).cost).toBe(55);
  });
  it('merging sheets in date order sums every unique day exactly once', () => {
    const a = sheet([row({ date: d(1), cost: 1.1 }), row({ date: d(2), cost: 2.2 })]);
    const b = sheet([row({ date: d(2), cost: 2.2 }), row({ date: d(3), cost: 3.3 })], { id: 'b' });
    const m = mergeSheets([a, b], 'M');
    expect(m.duplicates).toBe(1);
    expect(m.draft.rows.map((r) => r.date)).toEqual([d(1), d(2), d(3)]);
    expect(computeLogTotals(m.draft.rows).cost).toBe(6.6);
  });
  it('combinePageRows keeps date order when an earlier page arrives late', () => {
    const base = [row({ date: d(5), rhPresent: 150, rhPrevious: 140 }), row({ date: d(6), rhPresent: 160, rhPrevious: 150 })];
    const late = [row({ date: d(1), rhPresent: 100, rhPrevious: 90 }), row({ date: d(2), rhPresent: 110, rhPrevious: 100 })];
    const out = combinePageRows(base, late).rows;
    expect(out.map((r) => r.date)).toEqual([d(1), d(2), d(5), d(6)]);
  });
  it('does not mutate input rows', () => {
    const base = [row({ date: d(1), rhPresent: 100 })];
    const inc = [row({ date: d(2), rhPresent: 120, rhPrevious: 5 })];
    const snapshot = JSON.stringify([base, inc]);
    appendScannedRows(base, inc);
    expect(JSON.stringify([base, inc])).toBe(snapshot);
  });
});

describe('csv export', () => {
  it('writes numbers as plain decimals', () => {
    expect(formatCsvNumber(1e-7)).toBe('0.0000001');
    expect(formatCsvNumber(44525.92)).toBe('44525.92');
    expect(formatCsvNumber(0)).toBe('0');
    expect(formatCsvNumber(null)).toBe('');
    expect(formatCsvNumber(NaN)).toBe('');
  });
  it('neutralises spreadsheet formulas in text cells', () => {
    const csv = buildLogSheetCsv(sheet([row({ date: '2026-03-01', remarks: '=HYPERLINK("http://x","y")' }), row({ date: '2026-03-02', remarks: '@cmd' }), row({ date: '2026-03-03', remarks: '+1+1' })]));
    const lines = csv.split('\r\n');
    expect(lines[1]).toContain("'=HYPERLINK");
    expect(lines[2]).toContain("'@cmd");
    expect(lines[3]).toContain("'+1+1");
  });
  it('neutralises sheet titles in the combined export', () => {
    const csv = buildAllLogSheetsCsv([sheet([row({ date: '2026-03-01' })], { title: '=SUM(1)' })]);
    expect(csv).toContain("'=SUM(1)");
  });
  it('keeps negative numbers and ordinary remarks untouched', () => {
    const csv = buildLogSheetCsv(sheet([row({ date: '2026-03-01', cost: -5, remarks: 'oil change' })]));
    expect(csv).toContain(',-5,');
    expect(csv).toContain('oil change');
    expect(csv).not.toContain("'");
  });
});
