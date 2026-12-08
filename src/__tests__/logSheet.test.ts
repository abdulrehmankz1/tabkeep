import {
  COLUMN_LABELS,
  computeLogTotals,
  emptyLogRow,
  formatLogDate,
  formatLogMonth,
  formatLogNumber,
  LOG_FIELDS,
  LogRow,
  LogSheet,
  logSheetToCsv,
  parseLogDateInput,
  withRecomputedDiffs,
} from '../lib/logSheet';

const row = (patch: Partial<LogRow> = {}): LogRow => ({ ...emptyLogRow(), ...patch });

describe('formatLogNumber', () => {
  it('keeps decimals exactly', () => {
    expect(formatLogNumber(44525.92)).toBe('44525.92');
    expect(formatLogNumber(4460.5)).toBe('4460.5');
    expect(formatLogNumber(4460.6)).toBe('4460.6');
    expect(formatLogNumber(0.1)).toBe('0.1');
    expect(formatLogNumber(0)).toBe('0');
    expect(formatLogNumber(12)).toBe('12');
  });

  it('rounds to 2 decimals and avoids float noise', () => {
    expect(formatLogNumber(4460.6 - 4460.5)).toBe('0.1');
    expect(formatLogNumber(1.005 + 0.001)).toBe('1.01');
    expect(formatLogNumber(3.14159)).toBe('3.14');
  });

  it('returns empty string for null', () => {
    expect(formatLogNumber(null)).toBe('');
  });
});

describe('formatLogDate', () => {
  it('formats yyyy-mm-dd as dd-mm-yy', () => {
    expect(formatLogDate('2025-06-01')).toBe('01-06-25');
    expect(formatLogDate('2025-12-31')).toBe('31-12-25');
  });

  it('returns a dash for missing dates', () => {
    expect(formatLogDate(null)).toBe('—');
    expect(formatLogDate('')).toBe('—');
  });
});

describe('formatLogMonth', () => {
  it('formats yyyy-mm as month name and year', () => {
    expect(formatLogMonth('2025-06')).toBe('June 2025');
    expect(formatLogMonth('2024-01')).toBe('January 2024');
    expect(formatLogMonth('2024-12')).toBe('December 2024');
  });

  it('handles missing month', () => {
    expect(formatLogMonth(null)).toBe('Unknown month');
  });
});

describe('parseLogDateInput', () => {
  it('parses dd-mm-yy', () => {
    expect(parseLogDateInput('01-06-25', '2025-06')).toBe('2025-06-01');
    expect(parseLogDateInput('01-06-25', null)).toBe('2025-06-01');
    expect(parseLogDateInput('15/07/2024', '2025-06')).toBe('2024-07-15');
  });

  it('falls back to the sheet month and year', () => {
    expect(parseLogDateInput('5', '2025-06')).toBe('2025-06-05');
    expect(parseLogDateInput('5-7', '2025-06')).toBe('2025-07-05');
  });

  it('returns null for invalid input', () => {
    expect(parseLogDateInput('', '2025-06')).toBeNull();
    expect(parseLogDateInput('abc', '2025-06')).toBeNull();
    expect(parseLogDateInput('32-06-25', '2025-06')).toBeNull();
  });

  it('rejects days past the end of the month', () => {
    expect(parseLogDateInput('31-02-25', null)).toBeNull();
    expect(parseLogDateInput('29-02-25', null)).toBeNull();
    expect(parseLogDateInput('29-02-24', null)).toBe('2024-02-29');
    expect(parseLogDateInput('31-04-25', null)).toBeNull();
    expect(parseLogDateInput('30-04-25', null)).toBe('2025-04-30');
    expect(parseLogDateInput('31', '2025-06')).toBeNull();
    expect(parseLogDateInput('01-13-25', '2025-06')).toBeNull();
    expect(parseLogDateInput('00-06-25', '2025-06')).toBeNull();
    expect(parseLogDateInput('5', null)).toBeNull();
  });
});

describe('withRecomputedDiffs', () => {
  it('computes present minus previous rounded to 2dp', () => {
    const r = withRecomputedDiffs(row({ rhPresent: 4460.6, rhPrevious: 4460.5, kwhPresent: 44536.17, kwhPrevious: 44525.92 }));
    expect(r.rhDiff).toBe(0.1);
    expect(r.kwhDiff).toBe(10.25);
  });

  it('sets diff to null when a reading is missing', () => {
    const r = withRecomputedDiffs(row({ rhPresent: 4460.6, rhDiff: 9, kwhPrevious: 44525.92, kwhDiff: 9 }));
    expect(r.rhDiff).toBeNull();
    expect(r.kwhDiff).toBeNull();
  });

  it('does not mutate the input row', () => {
    const input = row({ rhPresent: 2, rhPrevious: 1 });
    const out = withRecomputedDiffs(input);
    expect(input.rhDiff).toBeNull();
    expect(out).not.toBe(input);
    expect(out.rhDiff).toBe(1);
  });
});

describe('computeLogTotals', () => {
  it('sums diffs and costs, treating nulls as zero', () => {
    const rows = [
      row({ rhDiff: 0.1, kwhDiff: 10.25, diesel: 1, maintenance: 0, cost: 100.5 }),
      row({ rhDiff: 0.2, kwhDiff: 0.05, diesel: null, maintenance: 2, cost: null }),
      row({ rhDiff: null, kwhDiff: 4.7, diesel: 2.5, maintenance: null, cost: 0.25 }),
    ];
    expect(computeLogTotals(rows)).toEqual({ rhRun: 0.3, kwhRun: 15, diesel: 3.5, maintenance: 2, cost: 100.75 });
  });

  it('returns zeros for no rows', () => {
    expect(computeLogTotals([])).toEqual({ rhRun: 0, kwhRun: 0, diesel: 0, maintenance: 0, cost: 0 });
  });
});

describe('emptyLogRow', () => {
  it('creates a blank row with all fields null', () => {
    const r = emptyLogRow('2025-06-01');
    expect(r.date).toBe('2025-06-01');
    expect(r.remarks).toBe('');
    expect(r.flags).toEqual({});
    for (const f of LOG_FIELDS) if (f !== 'date' && f !== 'remarks') expect(r[f]).toBeNull();
    expect(emptyLogRow().date).toBeNull();
  });

  it('gives each row a unique id', () => {
    const ids = new Set(Array.from({ length: 50 }, () => emptyLogRow().id));
    expect(ids.size).toBe(50);
  });
});

describe('logSheetToCsv', () => {
  const sheet = (rows: LogRow[]): LogSheet => ({ id: 's', title: 'Log', month: '2025-06', rows, createdAt: 0, updatedAt: 0 });

  it('writes header labels in field order', () => {
    const [header] = logSheetToCsv(sheet([])).split('\n');
    expect(header).toBe(LOG_FIELDS.map((f) => COLUMN_LABELS[f]).join(','));
    expect(header).toBe(
      'Date,Present R/H,Previous R/H,Difference,Present amount,Previous amount,Difference,Benefit,Maintenance,Cost,Remarks',
    );
  });

  it('writes formatted rows', () => {
    const r = row({
      date: '2025-06-20',
      rhPresent: 4460.6,
      rhPrevious: 4460.5,
      rhDiff: 0.1,
      kwhPresent: 44525.92,
      kwhPrevious: 44525.92,
      kwhDiff: 0,
      diesel: 0,
      maintenance: 0,
      remarks: 'ok',
    });
    const lines = logSheetToCsv(sheet([r])).split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('20-06-25,4460.6,4460.5,0.1,44525.92,44525.92,0,0,0,,ok');
  });

  it('escapes commas, quotes and newlines in remarks', () => {
    const lines = logSheetToCsv(
      sheet([row({ remarks: 'oil, filter' }), row({ remarks: 'said "fine"' }), row({ remarks: 'a\nb' })]),
    );
    expect(lines).toContain('—,,,,,,,,,,"oil, filter"');
    expect(lines).toContain('—,,,,,,,,,,"said ""fine"""');
    expect(lines).toContain('—,,,,,,,,,,"a\nb"');
  });
});
