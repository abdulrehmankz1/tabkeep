import { parseLogNumber } from '../lib/logSheet';

describe('parseLogNumber', () => {
  it('treats a comma before 1-2 digits as a decimal separator', () => {
    expect(parseLogNumber('4,5')).toBe(4.5);
    expect(parseLogNumber('4,46')).toBe(4.46);
  });

  it('treats other commas as thousands separators', () => {
    expect(parseLogNumber('4,460')).toBe(4460);
    expect(parseLogNumber('1,234,567')).toBe(1234567);
    expect(parseLogNumber('4,460.5')).toBe(4460.5);
    expect(parseLogNumber('1,234,56')).toBe(123456);
  });

  it('handles empty and unparseable input', () => {
    expect(parseLogNumber('  ')).toBeNull();
    expect(parseLogNumber('.')).toBeUndefined();
    expect(parseLogNumber('12.5')).toBe(12.5);
  });
});
