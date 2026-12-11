import { formatAmount, toPaisas } from '../lib/money';

describe('formatAmount', () => {
  it('formats whole rupees without decimals', () => {
    expect(formatAmount(150000)).toBe('Rs. 1,500');
  });

  it('formats paisas as decimals', () => {
    expect(formatAmount(15050)).toBe('Rs. 150.50');
  });

  it('formats negative amounts with a leading minus', () => {
    expect(formatAmount(-50000)).toBe('-Rs. 500');
  });

  it('formats zero', () => {
    expect(formatAmount(0)).toBe('Rs. 0');
  });

  it('rounds fractional paisas instead of showing a stray .00', () => {
    expect(formatAmount(9999.6)).toBe('Rs. 100');
    expect(formatAmount(10000.4)).toBe('Rs. 100');
    expect(formatAmount(3333.3)).toBe('Rs. 33.33');
  });

  it('never shows a negative zero or NaN', () => {
    expect(formatAmount(-0.4)).toBe('Rs. 0');
    expect(formatAmount(-0)).toBe('Rs. 0');
    expect(formatAmount(Number.NaN)).toBe('Rs. 0');
    expect(formatAmount(Number.POSITIVE_INFINITY)).toBe('Rs. 0');
  });

  it('keeps paisa precision on large values', () => {
    expect(formatAmount(999999999999)).toBe('Rs. 9,99,99,99,999.99');
    expect(formatAmount(-1)).toBe('-Rs. 0.01');
    expect(formatAmount(1005)).toBe('Rs. 10.05');
  });
});

describe('toPaisas', () => {
  it('converts rupees to integer paisas', () => {
    expect(toPaisas(150.5)).toBe(15050);
  });

  it('rounds fractional paisas', () => {
    expect(toPaisas(10.005)).toBe(1001);
  });
});
