import { formatPdfDate } from '../lib/pdfDate';

describe('formatPdfDate', () => {
  it('formats ISO dates', () => {
    expect(formatPdfDate('2026-11-02')).toBe('2 Nov 2026');
    expect(formatPdfDate('2026-12-31')).toBe('31 Dec 2026');
  });
  it('returns unparseable input unchanged', () => {
    expect(formatPdfDate('soon')).toBe('soon');
    expect(formatPdfDate('2026-13-01')).toBe('2026-13-01');
  });
});
