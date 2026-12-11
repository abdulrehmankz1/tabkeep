import {
  applyKey,
  autoComplete,
  evaluate,
  evaluateLive,
  formatExpression,
  formatNumber,
  repeatEquals,
  toAmountRaw,
} from '../lib/calculator';

function val(expr: string): string {
  const r = evaluate(expr);
  if (!r.ok) throw new Error(`${expr} -> ${r.error}`);
  return r.value;
}

function err(expr: string): string {
  const r = evaluate(expr);
  if (r.ok) throw new Error(`${expr} -> ${r.value}`);
  return r.error;
}

describe('precedence', () => {
  it.each([
    ['2+3×4', '14'],
    ['2+3x4', '14'],
    ['2*3+4', '10'],
    ['10-4-3', '3'],
    ['100÷10÷5', '2'],
    ['2+6÷3', '4'],
    ['(2+3)×4', '20'],
    ['2×(3+4)×5', '70'],
    ['((1+2)×(3+4))', '21'],
    ['8÷2×4', '16'],
    ['1-2+3', '2'],
  ])('%s = %s', (expr, expected) => {
    expect(val(expr)).toBe(expected);
  });
});

describe('unary and negatives', () => {
  it.each([
    ['-5', '-5'],
    ['-5+3', '-2'],
    ['5×-3', '-15'],
    ['5--3', '8'],
    ['--5', '5'],
    ['-(2+3)', '-5'],
    ['2×-(3+1)', '-8'],
    ['+5', '5'],
    ['-0', '0'],
    ['0×-5', '0'],
    ['(-2)×(-3)', '6'],
  ])('%s = %s', (expr, expected) => {
    expect(val(expr)).toBe(expected);
  });
});

describe('decimal safety', () => {
  it.each([
    ['0.1+0.2', '0.3'],
    ['0.3-0.1', '0.2'],
    ['0.1×3', '0.3'],
    ['1.1×1.1', '1.21'],
    ['19.99×3', '59.97'],
    ['0.7+0.1', '0.8'],
    ['4.35×100', '435'],
    ['1÷3×3', '1'],
    ['1÷3', '0.3333333333'],
    ['2÷3', '0.6666666667'],
    ['.5+.5', '1'],
    ['5.+1', '6'],
    ['1.10+1.10', '2.2'],
    ['0.000000000049', '0'],
    ['0.00000000005', '0.0000000001'],
    ['007+1', '8'],
  ])('%s = %s', (expr, expected) => {
    expect(val(expr)).toBe(expected);
  });
});

describe('percent', () => {
  it.each([
    ['200+10%', '220'],
    ['200-10%', '180'],
    ['200×10%', '20'],
    ['200÷10%', '2000'],
    ['50%', '0.5'],
    ['10%+5', '5.1'],
    ['100+10%+10%', '121'],
    ['(50+50)%', '1'],
    ['200+(5+5)%', '220'],
    ['200+-10%', '180'],
    ['10%%', '0.001'],
    ['1000+2.5%', '1025'],
    ['80×25%', '20'],
  ])('%s = %s', (expr, expected) => {
    expect(val(expr)).toBe(expected);
  });
});

describe('divide by zero', () => {
  it.each(['1÷0', '5÷(3-3)', '0÷0', '1÷0.0', '2+1÷0', '5÷0%', '1/0'])('%s', (expr) => {
    expect(err(expr)).toBe('divide_by_zero');
  });

  it('never produces Infinity or NaN', () => {
    const r = evaluate('1÷0');
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/Infinity|NaN/);
  });
});

describe('large and small numbers', () => {
  it('handles big products exactly', () => {
    expect(val('999999999999999×999999999999999')).toBe('999999999999998000000000000001');
  });

  it('rejects results beyond 30 integer digits', () => {
    expect(err('999999999999999×999999999999999×10')).toBe('overflow');
  });

  it('never emits scientific notation', () => {
    expect(val('100000000000000×1000000')).toBe('100000000000000000000');
    expect(val('1÷1000000')).toBe('0.000001');
  });

  it('rejects over-long numbers', () => {
    expect(err('1'.repeat(40))).toBe('too_long');
    expect(err('0.' + '1'.repeat(20))).toBe('too_long');
  });

  it('rejects over-long expressions', () => {
    expect(err('1+'.repeat(200) + '1')).toBe('too_long');
  });

  it('survives deep nesting without crashing', () => {
    const r = evaluate('('.repeat(100) + '1' + ')'.repeat(100));
    expect(r.ok).toBe(false);
  });

  it('survives long unary chains', () => {
    expect(evaluate('-'.repeat(100) + '1').ok).toBe(false);
  });

  it('rounds half away from zero', () => {
    expect(val('-0.00000000005')).toBe('-0.0000000001');
  });
});

describe('malformed input', () => {
  it.each(['2+', '+', '×3', '3×', '(', ')', '()', '(2', '2)', '2+(3', '1.2.3', '..', '.', '2 3', '5(3)', '(2)(3)', '%', '2%%%+', 'abc', '2+a', '1,000', '2^3', '3 ++ ×'])(
    '%s',
    (expr) => {
      expect(err(expr)).toBe('malformed');
    },
  );

  it('flags empty', () => {
    expect(err('')).toBe('empty');
    expect(err('   ')).toBe('empty');
  });

  it('does not use eval', () => {
    expect(err('process.exit()')).toBe('malformed');
    expect(err('1;2')).toBe('malformed');
  });

  it('ignores whitespace', () => {
    expect(val(' 2 + 3 × 4 ')).toBe('14');
  });
});

describe('autoComplete and evaluateLive', () => {
  it('strips trailing operators and closes parens', () => {
    expect(autoComplete('5+')).toBe('5');
    expect(autoComplete('2×(3+')).toBe('2×(3)');
    expect(autoComplete('(2+(3')).toBe('(2+(3))');
    expect(autoComplete('5.')).toBe('5');
    expect(autoComplete('5+(')).toBe('5');
  });

  it('evaluates partial expressions', () => {
    const r = evaluateLive('2×(3+4');
    expect(r).toEqual({ ok: true, value: '14' });
    expect(evaluateLive('').ok).toBe(false);
    expect(evaluateLive('-').ok).toBe(false);
  });
});

describe('applyKey', () => {
  const type = (keys: string[]) => keys.reduce(applyKey, '');

  it('builds simple expressions', () => {
    expect(type(['1', '2', '+', '3'])).toBe('12+3');
  });

  it('replaces consecutive operators', () => {
    expect(type(['5', '+', '×'])).toBe('5×');
    expect(type(['5', '×', '-'])).toBe('5×-');
    expect(type(['5', '×', '-', '+'])).toBe('5+');
  });

  it('blocks leading operators except minus', () => {
    expect(type(['+'])).toBe('');
    expect(type(['×'])).toBe('');
    expect(type(['-'])).toBe('-');
    expect(type(['(', '×'])).toBe('(');
    expect(type(['(', '-'])).toBe('(-');
  });

  it('handles leading zeros and decimals', () => {
    expect(type(['0', '0'])).toBe('0');
    expect(type(['0', '5'])).toBe('5');
    expect(type(['.'])).toBe('0.');
    expect(type(['1', '.', '.', '5'])).toBe('1.5');
    expect(type(['1', '+', '.', '5'])).toBe('1+0.5');
    expect(type(['1', '.', '+'])).toBe('1+');
  });

  it('caps digits', () => {
    expect(type(Array(20).fill('9')).length).toBe(15);
    expect(type(['1', '.', ...Array(15).fill('9')]).length).toBe(12);
  });

  it('inserts implicit multiplication', () => {
    expect(type(['5', '('])).toBe('5×(');
    expect(type(['(', '2', ')', '3'])).toBe('(2)×3');
    expect(type(['5', '%', '4'])).toBe('5%×4');
    expect(type(['(', '2', ')', '('])).toBe('(2)×(');
  });

  it('guards parentheses and percent', () => {
    expect(type([')'])).toBe('');
    expect(type(['5', ')'])).toBe('5');
    expect(type(['(', ')'])).toBe('(');
    expect(type(['(', '5', ')'])).toBe('(5)');
    expect(type(['%'])).toBe('');
    expect(type(['5', '+', '%'])).toBe('5+');
    expect(type(['5', '%', '%'])).toBe('5%%');
  });

  it('backspace removes one char and tolerates empty', () => {
    expect(applyKey('12', 'back')).toBe('1');
    expect(applyKey('', 'back')).toBe('');
  });

  it('caps expression length', () => {
    let e = '';
    for (let i = 0; i < 100; i++) e = applyKey(applyKey(e, '1'), '+');
    expect(e.length).toBeLessThanOrEqual(120);
  });

  it('ignores unknown keys', () => {
    expect(applyKey('5', 'z')).toBe('5');
  });

  it('produces evaluable output for typical sequences', () => {
    const e = type(['2', '0', '0', '+', '1', '0', '%']);
    expect(val(e)).toBe('220');
  });
});

describe('repeatEquals', () => {
  it('repeats the last operation', () => {
    expect(repeatEquals('5+3', '8')).toBe('8+3');
    expect(repeatEquals('2×3+4', '10')).toBe('10+4');
    expect(repeatEquals('200+10%', '220')).toBe('220+10%');
    expect(repeatEquals('(1+2)×3', '9')).toBe('9×3');
  });

  it('chains repeatedly', () => {
    let expr = '5+3';
    let result = val(expr);
    expr = repeatEquals(expr, result) as string;
    result = val(expr);
    expect(result).toBe('11');
    expr = repeatEquals(expr, result) as string;
    expect(val(expr)).toBe('14');
  });

  it('returns null when not applicable', () => {
    expect(repeatEquals('5', '5')).toBeNull();
    expect(repeatEquals('-5', '-5')).toBeNull();
    expect(repeatEquals('2×(3+4)', '14')).toBeNull();
    expect(repeatEquals('', '')).toBeNull();
  });
});

describe('formatting', () => {
  it('adds thousands separators for display only', () => {
    expect(formatNumber('1234567.891')).toBe('1,234,567.891');
    expect(formatNumber('-1000')).toBe('-1,000');
    expect(formatNumber('999')).toBe('999');
    expect(formatNumber('0.12345')).toBe('0.12345');
  });

  it('formats expressions', () => {
    expect(formatExpression('1000+2500×3')).toBe('1,000 + 2,500 × 3');
    expect(formatExpression('-5×-3')).toBe('-5 × -3');
    expect(formatExpression('(1234.5)%')).toBe('(1,234.5)%');
    expect(formatExpression('12.')).toBe('12.');
  });
});

describe('toAmountRaw', () => {
  it.each([
    ['12.5', '12.5'],
    ['12', '12'],
    ['0.005', '0.01'],
    ['0.004', null],
    ['1.999', '2'],
    ['0.3333333333', '0.33'],
    ['0', null],
    ['-5', null],
    ['12345678901', null],
    ['abc', null],
    ['10.05', '10.05'],
  ])('%s -> %s', (input, expected) => {
    expect(toAmountRaw(input)).toBe(expected);
  });
});
