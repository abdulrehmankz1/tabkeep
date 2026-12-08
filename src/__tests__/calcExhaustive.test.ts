import {
  applyExpressionKey,
  hasOperator,
  MAX_AMOUNT_EXPRESSION_LENGTH,
  resolveAmount,
  toExpressionPaisas,
} from '../lib/amountExpression';
import { applyKey, MAX_INTEGER_DIGITS, paisasToRaw, rawToPaisas } from '../lib/amountInput';
import { formatAmount } from '../lib/money';

const MAX_PAISAS = 999_999_999_999;

function type(keys: string[], start = ''): string {
  return keys.reduce((expr, key) => applyExpressionKey(expr, key), start);
}

function chars(seq: string): string[] {
  const out: string[] = [];
  for (const ch of seq) {
    if (ch === '<') out.push('back');
    else if (ch === 'C') out.push('clear');
    else if (ch === '*' || ch === 'x') out.push('×');
    else if (ch === '/') out.push('÷');
    else out.push(ch);
  }
  return out;
}

function typed(seq: string, start = ''): string {
  return type(chars(seq), start);
}

function paisasOf(seq: string): number | string {
  const r = resolveAmount(typed(seq));
  return r.ok ? r.paisas : r.reason;
}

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

// ---------------------------------------------------------------------------
// Independent reference model: token-based key handling + exact BigInt rationals.
// ---------------------------------------------------------------------------

const OPS = ['+', '-', '×', '÷'];
const isOp = (t: string) => OPS.includes(t);

function modelKey(tokens: string[], key: string): string[] {
  if (key === 'clear') return [];
  const next = [...tokens];
  const last = next[next.length - 1];
  if (key === 'back') {
    if (last === undefined) return next;
    const trimmed = last.slice(0, -1);
    if (trimmed === '') next.pop();
    else next[next.length - 1] = trimmed;
    return next;
  }
  if (isOp(key)) {
    if (last === undefined) return next;
    if (isOp(last)) {
      next[next.length - 1] = key;
      return next;
    }
    if (last.endsWith('.')) next[next.length - 1] = last.slice(0, -1);
    next.push(key);
    return next;
  }
  if (key === '.') {
    if (last === undefined || isOp(last)) next.push('0.');
    else if (last.includes('.')) return tokens;
    else next[next.length - 1] = last + '.';
  } else if (/^[0-9]$/.test(key)) {
    if (last === undefined || isOp(last)) next.push(key);
    else if (last === '0') next[next.length - 1] = key;
    else if (last.includes('.')) {
      if (last.split('.')[1].length >= 2) return tokens;
      next[next.length - 1] = last + key;
    } else {
      if (last.length >= MAX_INTEGER_DIGITS) return tokens;
      next[next.length - 1] = last + key;
    }
  } else {
    return tokens;
  }
  return next.join('').length > MAX_AMOUNT_EXPRESSION_LENGTH ? tokens : next;
}

interface Q {
  n: bigint;
  d: bigint;
}

const babs = (x: bigint) => (x < 0n ? -x : x);
function bgcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}
function q(n: bigint, d: bigint): Q {
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = bgcd(n, d);
  return { n: n / g, d: d / g };
}
function parseDecimal(s: string): Q {
  const [w, f = ''] = s.split('.');
  return q(BigInt((w || '0') + f), 10n ** BigInt(f.length));
}

type RefResult = { ok: true; paisas: number } | { ok: false; reason: string };

function refEvaluate(expr: string): { ok: true; value: Q } | { ok: false; reason: string } {
  let s = expr;
  while (s.length && /[+\-×÷.]$/.test(s)) s = s.slice(0, -1);
  if (s === '') return { ok: false, reason: 'empty' };
  const parts = s.split(/([+\-×÷])/);
  const nums = parts.filter((_, i) => i % 2 === 0).map(parseDecimal);
  const ops = parts.filter((_, i) => i % 2 === 1);
  const terms: Q[] = [nums[0]];
  const signs: string[] = ['+'];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const b = nums[i + 1];
    if (op === '×' || op === '÷') {
      const a = terms[terms.length - 1];
      if (op === '÷' && b.n === 0n) return { ok: false, reason: 'divide_by_zero' };
      terms[terms.length - 1] = op === '×' ? q(a.n * b.n, a.d * b.d) : q(a.n * b.d, a.d * b.n);
    } else {
      terms.push(b);
      signs.push(op);
    }
  }
  let acc: Q = { n: 0n, d: 1n };
  terms.forEach((t, i) => {
    acc = signs[i] === '+' ? q(acc.n * t.d + t.n * acc.d, acc.d * t.d) : q(acc.n * t.d - t.n * acc.d, acc.d * t.d);
  });
  return { ok: true, value: acc };
}

function refResolve(expr: string): RefResult {
  const ev = refEvaluate(expr);
  if (!ev.ok) return ev;
  const { n, d } = ev.value;
  if (n < 0n) return { ok: false, reason: 'negative' };
  const paisas = (n * 200n + d) / (2n * d);
  if (paisas === 0n) return { ok: false, reason: 'zero' };
  if (paisas > BigInt(MAX_PAISAS)) return { ok: false, reason: 'too_large' };
  return { ok: true, paisas: Number(paisas) };
}

function simplify(r: ReturnType<typeof resolveAmount>): RefResult {
  return r.ok ? { ok: true, paisas: r.paisas } : { ok: false, reason: r.reason };
}

const SHAPE =
  /^(?:(?:0|[1-9]\d{0,9})(?:\.\d{0,2})?(?:[+\-×÷](?:0|[1-9]\d{0,9})(?:\.\d{0,2})?)*[+\-×÷]?)?$/;

// ---------------------------------------------------------------------------

describe('keypad entry: digits, zeros, decimals', () => {
  it.each([
    ['5', '5'],
    ['0', '0'],
    ['00', '0'],
    ['0005', '5'],
    ['05', '5'],
    ['.5', '0.5'],
    ['.', '0.'],
    ['..', '0.'],
    ['5.', '5.'],
    ['5..', '5.'],
    ['5.5.5', '5.55'],
    ['1.2.3', '1.23'],
    ['12.345', '12.34'],
    ['12.3456789', '12.34'],
    ['0.05', '0.05'],
    ['0.00', '0.00'],
    ['0.0.0', '0.00'],
    ['1234567890', '1234567890'],
    ['12345678901', '1234567890'],
    ['1234567890.99', '1234567890.99'],
    ['1234567890.999', '1234567890.99'],
  ])('typing %p yields %p', (seq, expected) => {
    expect(typed(seq)).toBe(expected);
  });

  it('applyKey (single operand) keeps 10 integer digits and 2 decimals max', () => {
    expect(applyKey('9999999999', '9')).toBe('9999999999');
    expect(applyKey('9999999999', '.')).toBe('9999999999.');
    expect(applyKey('9999999999.9', '9')).toBe('9999999999.99');
    expect(applyKey('9999999999.99', '9')).toBe('9999999999.99');
    expect(applyKey('', 'back')).toBe('');
  });
});

describe('keypad entry: operators', () => {
  it.each([
    ['+', ''],
    ['×5', '5'],
    ['-5', '5'],
    ['5+', '5+'],
    ['5+-', '5-'],
    ['5+-×÷', '5÷'],
    ['5×-3', '5-3'],
    ['5.+', '5+'],
    ['5+.', '5+0.'],
    ['5+.5', '5+0.5'],
    ['5+0', '5+0'],
    ['5+00', '5+0'],
    ['5+007', '5+7'],
    ['5+0.0', '5+0.0'],
    ['1+2+3', '1+2+3'],
    ['5+3.', '5+3.'],
    ['5+3..2', '5+3.2'],
    ['1.5+2.25×3', '1.5+2.25×3'],
    ['5+12345678901', '5+1234567890'],
    ['5+1.239', '5+1.23'],
  ])('typing %p yields %p', (seq, expected) => {
    expect(typed(seq)).toBe(expected);
  });
});

describe('keypad entry: backspace and clear', () => {
  it.each([
    ['5<', ''],
    ['<', ''],
    ['<<<5', '5'],
    ['12<', '1'],
    ['12.5<', '12.'],
    ['12.5<<', '12'],
    ['5+<', '5'],
    ['5+3<', '5+'],
    ['5+3<<', '5'],
    ['5+3<<<', ''],
    ['5+3<<<<', ''],
    ['.<', '0'],
    ['.<5', '5'],
    ['.<<', ''],
    ['5+3C', ''],
    ['5+3C7', '7'],
    ['C', ''],
    ['5+3<×2', '5×2'],
  ])('typing %p yields %p', (seq, expected) => {
    expect(typed(seq)).toBe(expected);
  });

  it('long-press clear wipes a maximal expression in one key', () => {
    const big = typed('9999999999.99+9999999999.99+9999999999.99+9999999999.99');
    expect(big.length).toBeGreaterThan(40);
    expect(applyExpressionKey(big, 'clear')).toBe('');
  });

  it('ignores unknown keys (including "=" which the sheet keypad never sends)', () => {
    for (const key of ['=', '%', '(', ')', 'AC', 'e', '', ' ', '-1', '12']) {
      expect(applyExpressionKey('5+3', key)).toBe('5+3');
    }
  });
});

describe('resolveAmount: named arithmetic cases (paisas)', () => {
  it.each<[string, number | string]>([
    ['1/3', 33],
    ['2/3', 67],
    ['.1+.2', 30],
    ['0.1+0.2', 30],
    ['0.1×3', 30],
    ['0.3-0.1', 20],
    ['99/4', 2475],
    ['100000×3', 30_000_000],
    ['200000-0.01', 19_999_999],
    ['100000', 10_000_000],
    ['150000', 15_000_000],
    ['199999.99', 19_999_999],
    ['250000', 25_000_000],
    ['1000000', 100_000_000],
    ['199999.99+0.01', 20_000_000],
    ['150000+100000', 25_000_000],
    ['1000000/3', 33_333_333],
    ['1000000/7', 14_285_714],
    ['10/3×3', 1000],
    ['1/3+1/3+1/3', 100],
    ['2/3+2/3+2/3', 200],
    ['0.01/2', 1],
    ['0.01/3', 'zero'],
    ['0.05/10', 1],
    ['0.04/10', 'zero'],
    ['1.005', 100],
    ['2.675×1', 267],
    ['1.01×1.5', 152],
    ['1.01×1.005', 101],
    ['1.15×100', 11500],
    ['4.35×100', 43500],
    ['0.07×100', 700],
    ['19.99×3', 5997],
    ['33.33×3', 9999],
    ['0.29×100', 2900],
    ['1.1×1.1', 121],
    ['8.2-0.2', 800],
    ['2+3×4', 1400],
    ['10-2×3', 400],
    ['20/4×2', 1000],
    ['20/4/2', 250],
    ['100-50-25', 2500],
    ['5', 500],
    ['5.', 500],
    ['5+', 500],
    ['5×', 500],
    ['5÷', 500],
    ['5+3.', 800],
    ['5+.', 500],
    ['0', 'zero'],
    ['0.00', 'zero'],
    ['5-5', 'zero'],
    ['', 'empty'],
    ['5-8', 'negative'],
    ['0.01-0.02', 'negative'],
    ['1-1/3-2/3-0.01', 'negative'],
    ['5/0', 'divide_by_zero'],
    ['5/0.', 'divide_by_zero'],
    ['5/0.0', 'divide_by_zero'],
    ['5/0.00', 'divide_by_zero'],
    ['0/0', 'divide_by_zero'],
    ['5+1/0+3', 'divide_by_zero'],
    ['0/5', 'zero'],
    ['9999999999.99', 999_999_999_999],
    ['9999999999.99+0.01', 'too_large'],
    ['9999999999×10', 'too_large'],
    ['9999999999×9999999999×9999999999×9999999999', 'too_large'],
    ['9999999999.995', 999_999_999_999],
    ['9999999999.99+0.004', 999_999_999_999],
  ])('%p -> %p', (seq, expected) => {
    expect(paisasOf(seq)).toBe(expected);
  });

  it('rounds from the exact value, not a pre-rounded 10-decimal string (regression)', () => {
    // 10050000.01 / 10000000.01 = 1.004999999995000... -> exact rounding gives Rs 1.00.
    const expr = '10050000.01÷10000000.01';
    expect(typed('10050000.01/10000000.01')).toBe(expr);
    expect(refResolve(expr)).toEqual({ ok: true, paisas: 100 });
    expect(simplify(resolveAmount(expr))).toEqual({ ok: true, paisas: 100 });
  });

  it('a value just below half a paisa rounds down; just above rounds up', () => {
    // 2010000001/2000000001 ~ 1.004999999997...
    expect(paisasOf('20100000.01/20000000.01')).toBe(100);
    // 1005 / 1000 = 1.005 exactly -> half up
    expect(paisasOf('10.05/10')).toBe(101);
  });
});

describe('resolved value is an integer number of paisas (no float drift)', () => {
  it('raw <-> paisas round-trips for every paisa value 0.01..1000.00', () => {
    for (let p = 1; p <= 100_000; p++) {
      const raw = paisasToRaw(p);
      expect(rawToPaisas(raw)).toBe(p);
    }
  });

  it('raw <-> paisas round-trips for large paisa values near the 10-digit limit', () => {
    const rand = mulberry32(42);
    for (let i = 0; i < 20_000; i++) {
      const p = Math.floor(rand() * MAX_PAISAS) + 1;
      const raw = paisasToRaw(p);
      expect(rawToPaisas(raw)).toBe(p);
      const r = resolveAmount(raw);
      expect(r.ok && r.paisas).toBe(p);
    }
    for (const p of [MAX_PAISAS, MAX_PAISAS - 1, 999_999_999_901, 100_000_000_001, 2 ** 31, 2 ** 32 + 7]) {
      expect(rawToPaisas(paisasToRaw(p))).toBe(p);
    }
  });

  it('saved amounts (expense = -paisas, udhaar = +paisas) are safe integers', () => {
    for (const seq of ['1/3', '2/3', '.1+.2', '99/4', '100000×3', '200000-0.01', '199999.99', '9999999999.99']) {
      const r = resolveAmount(typed(seq));
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(Number.isSafeInteger(r.paisas)).toBe(true);
      expect(Number.isSafeInteger(-r.paisas)).toBe(true);
      expect(r.raw).toBe(paisasToRaw(r.paisas));
      expect(toExpressionPaisas(typed(seq))).toBe(r.paisas);
    }
  });

  it('editing an expense re-opens with the exact stored amount', () => {
    for (const stored of [-1, -10, -99, -100, -150, -2475, -33, -67, -10_000_000, -19_999_999, -999_999_999_999]) {
      const expr = paisasToRaw(stored);
      const r = resolveAmount(expr);
      expect(r.ok && -r.paisas).toBe(stored);
    }
  });

  it('PKR display (en-IN grouping) of the listed amounts', () => {
    expect(formatAmount(10_000_000)).toMatch(/1,00,000$/);
    expect(formatAmount(15_000_000)).toMatch(/1,50,000$/);
    expect(formatAmount(19_999_999)).toMatch(/1,99,999\.99$/);
    expect(formatAmount(25_000_000)).toMatch(/2,50,000$/);
    expect(formatAmount(100_000_000)).toMatch(/10,00,000$/);
    expect(formatAmount(30_000_000)).toMatch(/3,00,000$/);
    expect(formatAmount(2475)).toMatch(/24\.75$/);
    expect(formatAmount(30)).toMatch(/0\.30$/);
    expect(formatAmount(999_999_999_999)).toMatch(/9,99,99,99,999\.99$/);
  });
});

describe('long chains', () => {
  it('long "+1" chain stops at the length cap and still evaluates exactly', () => {
    const keys: string[] = [];
    for (let i = 0; i < 100; i++) keys.push('1', '+');
    const expr = type(keys);
    expect(expr.length).toBeLessThanOrEqual(MAX_AMOUNT_EXPRESSION_LENGTH + 1);
    expect(simplify(resolveAmount(expr))).toEqual(refResolve(expr));
  });

  it('long mixed chain of max-size operands', () => {
    const expr = typed('1234567890.12×9876543210.98÷1234.56+0.01-999999.99×2');
    expect(simplify(resolveAmount(expr))).toEqual(refResolve(expr));
  });

  it('chain of 0.1 additions has no float drift', () => {
    const expr = typed(Array(14).fill('.1').join('+'));
    expect(expr).toBe(Array(14).fill('0.1').join('+'));
    expect(paisasOf(Array(14).fill('.1').join('+'))).toBe(140);
    expect(refResolve(expr)).toEqual({ ok: true, paisas: 140 });
  });

  it('repeated ÷3 then ×3 chain', () => {
    expect(paisasOf('100/3/3/3×3×3×3')).toBe(10000);
    expect(paisasOf('1/3/3/3/3/3/3/3/3×3×3×3×3×3×3×3×3')).toBe(100);
  });
});

describe('seeded fuzz: random key sequences vs reference model', () => {
  const KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '×', '÷', 'back'];

  function randomKey(rand: () => number): string {
    const r = rand();
    if (r < 0.005) return 'clear';
    if (r < 0.45) return String(Math.floor(rand() * 10));
    if (r < 0.55) return '0';
    if (r < 0.63) return '.';
    if (r < 0.88) return ['+', '-', '×', '÷'][Math.floor(rand() * 4)];
    if (r < 0.97) return 'back';
    return KEYS[Math.floor(rand() * KEYS.length)];
  }

  it.each([1, 7, 1234, 99991, 31337])('seed %p: 2000 sequences match the reference exactly', (seed) => {
    const rand = mulberry32(seed);
    for (let i = 0; i < 2000; i++) {
      const len = 1 + Math.floor(rand() * 90);
      let expr = '';
      let tokens: string[] = [];
      const history: string[] = [];
      for (let k = 0; k < len; k++) {
        const key = randomKey(rand);
        history.push(key);
        expr = applyExpressionKey(expr, key);
        tokens = modelKey(tokens, key);
        if (expr !== tokens.join('')) {
          throw new Error(`state mismatch after ${JSON.stringify(history)}: ${expr} vs ${tokens.join('')}`);
        }
        if (!SHAPE.test(expr) || expr.length > MAX_AMOUNT_EXPRESSION_LENGTH + 1) {
          throw new Error(`bad shape ${JSON.stringify(expr)} after ${JSON.stringify(history)}`);
        }
      }
      const actual = simplify(resolveAmount(expr));
      const expected = refResolve(expr);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`value mismatch for ${expr}: ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`);
      }
      const r = resolveAmount(expr);
      if (r.ok) {
        expect(Number.isSafeInteger(r.paisas)).toBe(true);
        expect(r.paisas).toBeGreaterThan(0);
        expect(r.paisas).toBeLessThanOrEqual(MAX_PAISAS);
        expect(rawToPaisas(r.raw)).toBe(r.paisas);
      }
      expect(hasOperator(expr)).toBe(/[+\-×÷]/.test(expr));
    }
  });

  it('random operand expressions (incl. huge values) match the reference', () => {
    const rand = mulberry32(2024);
    const operand = () => {
      const digits = 1 + Math.floor(rand() * 10);
      let whole = String(1 + Math.floor(rand() * 9));
      for (let i = 1; i < digits; i++) whole += Math.floor(rand() * 10);
      if (rand() < 0.15) whole = '0';
      const decs = Math.floor(rand() * 3);
      let frac = '';
      for (let i = 0; i < decs; i++) frac += Math.floor(rand() * 10);
      return decs ? `${whole}.${frac}` : whole;
    };
    for (let i = 0; i < 10_000; i++) {
      const count = 1 + Math.floor(rand() * 5);
      let expr = operand();
      for (let k = 1; k < count; k++) expr += OPS[Math.floor(rand() * 4)] + operand();
      if (expr.length > MAX_AMOUNT_EXPRESSION_LENGTH) continue;
      expect(simplify(resolveAmount(expr))).toEqual(refResolve(expr));
    }
  });

  it('constructed half-paisa boundary divisions round exactly (5000 cases)', () => {
    const rand = mulberry32(555);
    const modInv = (a: bigint, m: bigint) => {
      for (let x = 1n; x < m; x++) if ((a * x) % m === 1n) return x;
      throw new Error('no inverse');
    };
    let checked = 0;
    while (checked < 5000) {
      let B = BigInt(Math.floor(1e8 + rand() * 9e11));
      if (B % 2n === 0n) B += 1n;
      if (B % 5n === 0n) B += 2n;
      const r = BigInt(2 * Math.floor(rand() * 5) + 1) * (rand() < 0.5 ? 1n : -1n);
      const inv = modInv(B % 200n, 200n);
      let s = (((r % 200n) + 200n) % 200n) * inv % 200n;
      s += 200n * BigInt(Math.floor(rand() * 3));
      const num = s * B - r;
      if (num <= 0n || num % 200n !== 0n) continue;
      const A = num / 200n;
      const fmt = (v: bigint) => `${v / 100n}.${String(v % 100n).padStart(2, '0')}`;
      const a = fmt(A);
      const b = fmt(B);
      if (a.split('.')[0].length > 10 || b.split('.')[0].length > 10) continue;
      const expr = `${a}÷${b}`;
      const expected = refResolve(expr);
      expect(simplify(resolveAmount(expr))).toEqual(expected);
      if (expected.ok) {
        expect(BigInt(expected.paisas)).toBe(r > 0n ? (s - 1n) / 2n : (s + 1n) / 2n);
      }
      checked++;
    }
  });
});
