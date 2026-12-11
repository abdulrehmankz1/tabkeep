import {
  applyExpressionKey,
  formatAmountExpression,
  hasOperator,
  resolveAmount,
  toExpressionPaisas,
} from '../lib/amountExpression';
import { applyKey, paisasToRaw, rawToPaisas } from '../lib/amountInput';

function type(keys: string[], start = ''): string {
  return keys.reduce((expr, key) => applyExpressionKey(expr, key), start);
}

function paisas(expression: string): number | string {
  const r = resolveAmount(expression);
  return r.ok ? r.paisas : r.reason;
}

describe('applyExpressionKey typing', () => {
  it('matches the plain keypad reducer when no operator is used', () => {
    const sequences = [
      ['1', '2', '.', '5', '0', '5'],
      ['0', '0', '5'],
      ['.', '5'],
      ['1', '.', '.', '2'],
      ['9', '9', '9', '9', '9', '9', '9', '9', '9', '9', '9'],
      ['1', '2', 'back', 'back', 'back', '4'],
    ];
    for (const seq of sequences) {
      let plain = '';
      for (const key of seq) plain = applyKey(plain, key);
      expect(type(seq)).toBe(plain);
    }
  });

  it('ignores a leading operator', () => {
    expect(type(['+'])).toBe('');
    expect(type(['-'])).toBe('');
    expect(type(['×', '5'])).toBe('5');
  });

  it('replaces a repeated operator', () => {
    expect(type(['2', '+', '-', '×', '÷'])).toBe('2÷');
  });

  it('drops a dangling decimal point before an operator', () => {
    expect(type(['2', '.', '+'])).toBe('2+');
  });

  it('limits decimals per number, not per expression', () => {
    expect(type(['1', '.', '2', '5', '9', '+', '3', '.', '5', '5', '5'])).toBe('1.25+3.55');
  });

  it('limits integer digits per number', () => {
    const big = '1'.repeat(10);
    expect(type(['1'], big + '+')).toBe(big + '+1');
    expect(type(['1'], big)).toBe(big);
  });

  it('starts a fresh number with 0. after an operator', () => {
    expect(type(['5', '+', '.', '5'])).toBe('5+0.5');
  });

  it('collapses a lone zero after an operator', () => {
    expect(type(['5', '+', '0', '7'])).toBe('5+7');
  });

  it('backspace removes one char, including operators', () => {
    expect(type(['back'], '12+3')).toBe('12+');
    expect(type(['back'], '12+')).toBe('12');
    expect(type(['back'], '')).toBe('');
  });

  it('clear empties everything', () => {
    expect(type(['clear'], '12+3×4')).toBe('');
  });

  it('ignores unknown keys', () => {
    expect(type(['%'], '12')).toBe('12');
  });

  it('caps total expression length', () => {
    let expr = '';
    for (let i = 0; i < 40; i++) expr = type(['1', '+'], expr);
    expect(expr.length).toBeLessThanOrEqual(61);
    const capped = type(['1'], expr + '1'.repeat(1));
    expect(capped.length).toBeLessThanOrEqual(61);
  });
});

describe('resolveAmount', () => {
  it('respects operator precedence', () => {
    expect(paisas('2+3×4')).toBe(1400);
    expect(paisas('250+120-30×2÷4')).toBe(35500);
  });

  it('ignores trailing operators and dots', () => {
    expect(paisas('250+')).toBe(25000);
    expect(paisas('250×÷')).toBe(25000);
    expect(paisas('5.')).toBe(500);
    expect(paisas('5.+')).toBe(500);
  });

  it('adds decimals exactly', () => {
    expect(paisas('0.1+0.2')).toBe(30);
    const r = resolveAmount('0.1+0.2');
    expect(r.ok && r.raw).toBe('0.3');
  });

  it('rounds half-up to two decimals', () => {
    expect(paisas('100÷3')).toBe(3333);
    expect(paisas('200÷3')).toBe(6667);
    expect(paisas('0.005')).toBe(1);
    expect(paisas('0.004')).toBe('zero');
    expect(paisas('1÷8')).toBe(13);
    expect(paisas('5÷1000')).toBe(1);
  });

  it('blocks negative results', () => {
    expect(paisas('5-10')).toBe('negative');
    expect(paisas('0-0.001')).toBe('negative');
  });

  it('allows intermediate negatives when the final result is positive', () => {
    expect(paisas('5-8+10')).toBe(700);
  });

  it('blocks zero results', () => {
    expect(paisas('5-5')).toBe('zero');
    expect(paisas('0')).toBe('zero');
    expect(paisas('0×99')).toBe('zero');
  });

  it('blocks empty input', () => {
    expect(paisas('')).toBe('empty');
  });

  it('blocks divide by zero', () => {
    expect(paisas('5÷0')).toBe('divide_by_zero');
    expect(paisas('5÷0.00')).toBe('divide_by_zero');
    expect(paisas('5÷(0)')).toBe('divide_by_zero');
  });

  it('blocks results that are too large', () => {
    expect(paisas('9999999999×9')).toBe('too_large');
    expect(paisas('9999999999+1')).toBe('too_large');
    expect(paisas('9999999999.99')).toBe(999999999999);
    expect(paisas('9999999999.995')).toBe('too_large');
  });

  it('survives absurdly long chains', () => {
    const chain = Array(30).fill('9999999999').join('×');
    expect(paisas(chain)).toBe('too_large');
  });

  it('handles repeated operators after normalisation', () => {
    expect(paisas(type(['5', '+', '+', '×', '3']))).toBe(1500);
  });

  it('returns a message for blocked reasons', () => {
    const r = resolveAmount('5÷0');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/zero/i);
  });

  it('matches rawToPaisas for plain typing', () => {
    for (const raw of ['150.50', '1', '0.99', '12.5', '9999999999.99', '0.01']) {
      expect(paisas(raw)).toBe(rawToPaisas(raw));
    }
  });
});

describe('edit-mode round trip', () => {
  it('prefilled paisas become a plain number that evaluates back to the same paisas', () => {
    for (const p of [1, 5, 99, 100, 1050, 12345, 100000, 999999999999]) {
      const raw = paisasToRaw(p);
      expect(hasOperator(raw)).toBe(false);
      expect(paisas(raw)).toBe(p);
    }
  });

  it('prefilled values can be extended with operators', () => {
    const raw = paisasToRaw(25050);
    const expr = type(['+', '4', '9', '.', '5'], raw);
    expect(expr).toBe('250.5+49.5');
    expect(paisas(expr)).toBe(30000);
  });
});

describe('helpers', () => {
  it('detects operators', () => {
    expect(hasOperator('12')).toBe(false);
    expect(hasOperator('12+')).toBe(true);
  });

  it('formats the expression for display', () => {
    expect(formatAmountExpression('250+120×2')).toBe('250 + 120 × 2');
    expect(formatAmountExpression('250+')).toBe('250 +');
  });

  it('toExpressionPaisas returns 0 for blocked input', () => {
    expect(toExpressionPaisas('5-10')).toBe(0);
    expect(toExpressionPaisas('5+5')).toBe(1000);
  });
});
