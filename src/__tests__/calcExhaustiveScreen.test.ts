import {
  applyKey,
  autoComplete,
  evaluate,
  evaluateLive,
  MAX_EXPRESSION_LENGTH,
  repeatEquals,
  toAmountRaw,
} from '../lib/calculator';

// Mirrors the key/equals state machine in app/calculator.tsx (handleKey / handleEquals).
interface Screen {
  expr: string;
  evaluated: boolean;
  lastExpr: string | null;
  error: string | null;
}

function press(s: Screen, key: string): Screen {
  const next = { ...s, error: null as string | null };
  if (key === 'AC') return { expr: '', evaluated: false, lastExpr: null, error: null };
  if (key === '=') {
    if (s.evaluated && s.lastExpr) {
      const repeated = repeatEquals(s.lastExpr, s.expr);
      if (!repeated) return next;
      const result = evaluate(repeated);
      if (result.ok) return { ...next, expr: result.value, lastExpr: repeated };
      return { ...next, error: result.error };
    }
    const completed = autoComplete(s.expr);
    if (completed === '') return next;
    const result = evaluate(completed);
    if (!result.ok) return { ...next, error: result.error };
    return { ...next, expr: result.value, evaluated: true, lastExpr: completed };
  }
  let base = s.expr;
  if (s.evaluated) {
    if (/^[0-9.(]$/.test(key)) base = '';
    next.evaluated = false;
    next.lastExpr = null;
  }
  next.expr = applyKey(base, key);
  return next;
}

function run(seq: string): Screen {
  let s: Screen = { expr: '', evaluated: false, lastExpr: null, error: null };
  for (const ch of seq) {
    const key = ch === '*' ? '×' : ch === '/' ? '÷' : ch === '<' ? 'back' : ch === 'A' ? 'AC' : ch;
    s = press(s, key);
  }
  return s;
}

function shown(seq: string): string {
  const s = run(seq);
  return s.error ? `error:${s.error}` : s.expr;
}

function amountFor(seq: string): string | null {
  const s = run(seq);
  const value = s.evaluated ? s.expr : evaluateLive(s.expr).ok ? (evaluateLive(s.expr) as { value: string }).value : null;
  return value ? toAmountRaw(value) : null;
}

describe('calculator screen: basic results after "="', () => {
  it.each([
    ['1/3=', '0.3333333333'],
    ['2/3=', '0.6666666667'],
    ['.1+.2=', '0.3'],
    ['0.1+0.2=', '0.3'],
    ['99/4=', '24.75'],
    ['100000*3=', '300000'],
    ['200000-0.01=', '199999.99'],
    ['100000=', '100000'],
    ['150000=', '150000'],
    ['199999.99=', '199999.99'],
    ['250000=', '250000'],
    ['1000000=', '1000000'],
    ['5-8=', '-3'],
    ['0-0.01=', '-0.01'],
    ['2+3*4=', '14'],
    ['10/4=', '2.5'],
    ['5.=', '5'],
    ['.5=', '0.5'],
    ['5+=', '5'],
    ['5*=', '5'],
    ['0005=', '5'],
    ['5+0005=', '10'],
  ])('%p shows %p', (seq, expected) => {
    expect(shown(seq)).toBe(expected);
  });

  it.each([
    ['5/0=', 'error:divide_by_zero'],
    ['5/0.=', 'error:divide_by_zero'],
    ['0/0=', 'error:divide_by_zero'],
    ['5/(3-3)=', 'error:divide_by_zero'],
  ])('%p shows %p', (seq, expected) => {
    expect(shown(seq)).toBe(expected);
  });

  it('"=" on empty input does nothing', () => {
    expect(run('=')).toEqual({ expr: '', evaluated: false, lastExpr: null, error: null });
    expect(run('===')).toEqual({ expr: '', evaluated: false, lastExpr: null, error: null });
  });

  it('after a divide-by-zero error the expression is kept and editable', () => {
    const s = run('5/0=');
    expect(s.expr).toBe('5÷0');
    expect(s.evaluated).toBe(false);
    expect(shown('5/0=<2=')).toBe('2.5');
  });
});

describe('calculator screen: repeated "=" and chaining', () => {
  it.each([
    ['5+3=', '8'],
    ['5+3==', '11'],
    ['5+3===', '14'],
    ['10-3==', '4'],
    ['10-3===', '1'],
    ['10-3====', '-2'],
    ['10-3=====', '-5'],
    ['2*3==', '18'],
    ['2*3===', '54'],
    ['100/2==', '25'],
    ['100/4===', '1.5625'],
    ['1/3==', '0.1111111111'],
    ['2+3*4==', '56'],
    ['5+3=*2=', '16'],
    ['5+3=+1=', '9'],
    ['5+3=+1==', '10'],
    ['5+3=7=', '7'],
    ['5+3=.5=', '0.5'],
    ['5+3=A', ''],
    ['5+3=<', ''],
    ['12+3=<=', '1'],
    ['1/3=*3=', '0.9999999999'],
  ])('%p shows %p', (seq, expected) => {
    expect(shown(seq)).toBe(expected);
  });

  it('repeated "=" after a negative operand is ignored (documented limitation)', () => {
    expect(shown('5*-3=')).toBe('-15');
    expect(shown('5*-3==')).toBe('-15');
  });

  it('repeated "=" onto a divide-by-zero constant reports the error', () => {
    expect(run('5/0=').error).toBe('divide_by_zero');
  });

  it('20 repeated "=" stays exact for + and ×', () => {
    expect(shown('0.1+0.1' + '='.repeat(20))).toBe('2.1');
    expect(shown('1*2' + '='.repeat(20))).toBe(String(2 ** 20));
  });
});

describe('calculator screen: operator after operator, decimals, zeros', () => {
  it.each([
    ['5+*', '5×'],
    ['5*/', '5÷'],
    ['5*-', '5×-'],
    ['5*-+', '5+'],
    ['5/-3', '5÷-3'],
    ['+', ''],
    ['*', ''],
    ['-', '-'],
    ['--', '-'],
    ['-5', '-5'],
    ['5..', '5.'],
    ['5.5.5', '5.55'],
    ['.', '0.'],
    ['00', '0'],
    ['05', '5'],
    ['5+00', '5+0'],
    ['5.+', '5+'],
    ['1234567890123456', '123456789012345'],
    ['1.12345678901', '1.1234567890'],
  ])('%p -> %p', (seq, expected) => {
    expect(run(seq).expr).toBe(expected);
  });
});

describe('calculator screen: "Use in expense" amount', () => {
  it.each<[string, string | null]>([
    ['1/3=', '0.33'],
    ['2/3=', '0.67'],
    ['.1+.2=', '0.3'],
    ['99/4=', '24.75'],
    ['100000*3=', '300000'],
    ['200000-0.01=', '199999.99'],
    ['199999.99', '199999.99'],
    ['5-8=', null],
    ['0', null],
    ['0.001', null],
    ['0.005', '0.01'],
    ['9999999999.99', '9999999999.99'],
    ['9999999999.995', null],
    ['10000000000', null],
    ['5/0', null],
  ])('%p -> %p', (seq, expected) => {
    expect(amountFor(seq)).toBe(expected);
  });

  it('the amount always passes the add-expense param guard', () => {
    for (const seq of ['1/3=', '2/3=', '99/4=', '100000*3=', '200000-0.01=', '0.005', '9999999999.99']) {
      const raw = amountFor(seq);
      expect(raw).toMatch(/^\d{1,10}(\.\d{1,2})?$/);
    }
  });
});

describe('calculator screen: fuzz', () => {
  function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '×', '÷', '(', ')', '%', 'back', '=', 'AC'];
  const WEIGHTS = [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 4, 4, 4, 4, 4, 2, 2, 1, 3, 3, 0.2];
  const total = WEIGHTS.reduce((a, b) => a + b, 0);

  it.each([3, 17, 4242])('seed %p: 3000 random sessions never crash and keep invariants', (seed) => {
    const rand = mulberry32(seed);
    const pick = () => {
      let r = rand() * total;
      for (let i = 0; i < KEYS.length; i++) {
        r -= WEIGHTS[i];
        if (r <= 0) return KEYS[i];
      }
      return '0';
    };
    for (let i = 0; i < 3000; i++) {
      let s: Screen = { expr: '', evaluated: false, lastExpr: null, error: null };
      const len = 1 + Math.floor(rand() * 60);
      for (let k = 0; k < len; k++) {
        s = press(s, pick());
        expect(s.expr.length).toBeLessThanOrEqual(Math.max(MAX_EXPRESSION_LENGTH, 64));
        const live = evaluateLive(s.expr);
        if (live.ok) {
          expect(live.value).toMatch(/^-?\d+(\.\d{1,10})?$/);
          expect(live.value).not.toBe('-0');
          const raw = toAmountRaw(live.value);
          if (raw !== null) expect(raw).toMatch(/^\d{1,10}(\.\d{1,2})?$/);
        }
      }
    }
  });
});
