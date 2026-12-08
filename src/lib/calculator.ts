export type CalcErrorCode = 'empty' | 'malformed' | 'divide_by_zero' | 'overflow' | 'too_long';

export type CalcResult = { ok: true; value: string } | { ok: false; error: CalcErrorCode; message: string };

export const MAX_EXPRESSION_LENGTH = 120;
export const MAX_TYPED_INTEGER_DIGITS = 15;
export const MAX_DECIMALS = 10;
export const MAX_RESULT_INTEGER_DIGITS = 30;
const MAX_PARSED_INTEGER_DIGITS = 30;
const MAX_PARSED_DECIMALS = 12;
const MAX_RATIONAL_DIGITS = 400;
const MAX_NESTING = 40;

const ERROR_MESSAGES: Record<CalcErrorCode, string> = {
  empty: 'Nothing to calculate',
  malformed: 'Invalid expression',
  divide_by_zero: "Can't divide by zero",
  overflow: 'Number too large',
  too_long: 'Expression too long',
};

class CalcError extends Error {
  constructor(readonly code: CalcErrorCode) {
    super(code);
  }
}

interface Rat {
  n: bigint;
  d: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return a;
}

function rat(n: bigint, d: bigint): Rat {
  if (d === 0n) throw new CalcError('divide_by_zero');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n < 0n ? -n : n, d);
  if (g > 1n) {
    n /= g;
    d /= g;
  }
  if (n === 0n) d = 1n;
  if (n.toString().length > MAX_RATIONAL_DIGITS || d.toString().length > MAX_RATIONAL_DIGITS) {
    throw new CalcError('overflow');
  }
  return { n, d };
}

const add = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Rat, b: Rat) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
const neg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
const HUNDRED: Rat = { n: 100n, d: 1n };

function div(a: Rat, b: Rat): Rat {
  if (b.n === 0n) throw new CalcError('divide_by_zero');
  return rat(a.n * b.d, a.d * b.n);
}

type Token =
  | { type: 'num'; value: Rat }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'percent' };

const OP_ALIASES: Record<string, '+' | '-' | '*' | '/'> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '–': '-',
  '×': '*',
  x: '*',
  X: '*',
  '*': '*',
  '÷': '/',
  '/': '/',
};

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      i++;
      continue;
    }
    if (isDigit(ch) || ch === '.') {
      let j = i;
      let whole = '';
      let frac = '';
      let seenDot = false;
      while (j < input.length && (isDigit(input[j]) || input[j] === '.')) {
        if (input[j] === '.') {
          if (seenDot) throw new CalcError('malformed');
          seenDot = true;
        } else if (seenDot) {
          frac += input[j];
        } else {
          whole += input[j];
        }
        j++;
      }
      if (whole === '' && frac === '') throw new CalcError('malformed');
      const wholeTrimmed = whole.replace(/^0+(?=\d)/, '');
      if (wholeTrimmed.length > MAX_PARSED_INTEGER_DIGITS || frac.length > MAX_PARSED_DECIMALS) {
        throw new CalcError('too_long');
      }
      tokens.push({
        type: 'num',
        value: rat(BigInt((whole || '0') + frac), 10n ** BigInt(frac.length)),
      });
      i = j;
      continue;
    }
    if (ch === '(') tokens.push({ type: 'lparen' });
    else if (ch === ')') tokens.push({ type: 'rparen' });
    else if (ch === '%') tokens.push({ type: 'percent' });
    else if (ch in OP_ALIASES) tokens.push({ type: 'op', value: OP_ALIASES[ch] });
    else throw new CalcError('malformed');
    i++;
  }
  return tokens;
}

interface Val {
  v: Rat;
  pct: boolean;
}

class Parser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): Rat {
    const result = this.expression();
    if (this.pos < this.tokens.length) throw new CalcError('malformed');
    return result.v;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private isOp(op: string): boolean {
    const t = this.peek();
    return !!t && t.type === 'op' && t.value === op;
  }

  private expression(): Val {
    let left = this.term().v;
    for (;;) {
      const isAdd = this.isOp('+');
      if (!isAdd && !this.isOp('-')) break;
      this.pos++;
      const right = this.term();
      const amount = right.pct ? mul(left, right.v) : right.v;
      left = isAdd ? add(left, amount) : sub(left, amount);
    }
    return { v: left, pct: false };
  }

  private term(): Val {
    let left = this.factor();
    for (;;) {
      const isMul = this.isOp('*');
      if (!isMul && !this.isOp('/')) break;
      this.pos++;
      const right = this.factor();
      left = { v: isMul ? mul(left.v, right.v) : div(left.v, right.v), pct: false };
    }
    return left;
  }

  private factor(): Val {
    if (++this.depth > MAX_NESTING) throw new CalcError('too_long');
    try {
      if (this.isOp('-')) {
        this.pos++;
        const inner = this.factor();
        return { v: neg(inner.v), pct: inner.pct };
      }
      if (this.isOp('+')) {
        this.pos++;
        return this.factor();
      }
      let value = this.atom();
      while (this.peek()?.type === 'percent') {
        this.pos++;
        value = { v: div(value.v, HUNDRED), pct: true };
      }
      return value;
    } finally {
      this.depth--;
    }
  }

  private atom(): Val {
    const t = this.peek();
    if (!t) throw new CalcError('malformed');
    if (t.type === 'num') {
      this.pos++;
      return { v: t.value, pct: false };
    }
    if (t.type === 'lparen') {
      this.pos++;
      const inner = this.expression();
      if (this.peek()?.type !== 'rparen') throw new CalcError('malformed');
      this.pos++;
      return inner;
    }
    throw new CalcError('malformed');
  }
}

function formatRat(r: Rat): string {
  const negative = r.n < 0n;
  const abs = negative ? -r.n : r.n;
  const scale = 10n ** BigInt(MAX_DECIMALS);
  const scaled = (abs * scale * 2n + r.d) / (r.d * 2n);
  if (scaled === 0n) return '0';
  const whole = (scaled / scale).toString();
  if (whole.length > MAX_RESULT_INTEGER_DIGITS) throw new CalcError('overflow');
  const frac = (scaled % scale).toString().padStart(MAX_DECIMALS, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`;
}

function fail(code: CalcErrorCode): { ok: false; error: CalcErrorCode; message: string } {
  return { ok: false, error: code, message: ERROR_MESSAGES[code] };
}

export function evaluate(expression: string): CalcResult {
  try {
    if (expression.length > MAX_EXPRESSION_LENGTH * 2) return fail('too_long');
    const tokens = tokenize(expression);
    if (tokens.length === 0) return fail('empty');
    return { ok: true, value: formatRat(new Parser(tokens).parse()) };
  } catch (error) {
    if (error instanceof CalcError) return fail(error.code);
    if (error instanceof RangeError) return fail('overflow');
    return fail('malformed');
  }
}

const OPERATOR_CHARS = '+-×÷';

function isOperatorChar(ch: string): boolean {
  return ch !== '' && OPERATOR_CHARS.includes(ch);
}

export function autoComplete(expression: string): string {
  let out = expression;
  while (out.length > 0) {
    const last = out[out.length - 1];
    if (isOperatorChar(last) || last === '(' || last === '.') out = out.slice(0, -1);
    else break;
  }
  let open = 0;
  for (const ch of out) {
    if (ch === '(') open++;
    else if (ch === ')') open = Math.max(0, open - 1);
  }
  return out + ')'.repeat(open);
}

export function evaluateLive(expression: string): CalcResult {
  const completed = autoComplete(expression);
  if (completed === '') return fail('empty');
  return evaluate(completed);
}

export type PaisaResult =
  | { ok: true; paisas: bigint; negative: boolean }
  | { ok: false; error: CalcErrorCode; message: string };

export function evaluateLivePaisas(expression: string): PaisaResult {
  const completed = autoComplete(expression);
  if (completed === '') return fail('empty');
  try {
    if (completed.length > MAX_EXPRESSION_LENGTH * 2) return fail('too_long');
    const tokens = tokenize(completed);
    if (tokens.length === 0) return fail('empty');
    const r = new Parser(tokens).parse();
    const negative = r.n < 0n;
    const abs = negative ? -r.n : r.n;
    return { ok: true, paisas: (abs * 200n + r.d) / (r.d * 2n), negative };
  } catch (error) {
    if (error instanceof CalcError) return fail(error.code);
    if (error instanceof RangeError) return fail('overflow');
    return fail('malformed');
  }
}

export function applyKey(expression: string, key: string): string {
  if (key === 'back') return expression.slice(0, -1);
  let expr = expression;
  const last = expr[expr.length - 1] ?? '';
  const segment = /[0-9.]*$/.exec(expr)?.[0] ?? '';

  if (isDigit(key)) {
    if (last === ')' || last === '%') expr += '×';
    else if (segment === '0') expr = expr.slice(0, -1);
    else if (segment !== '') {
      const [whole, frac] = segment.split('.');
      if (frac !== undefined ? frac.length >= MAX_DECIMALS : whole.length >= MAX_TYPED_INTEGER_DIGITS) {
        return expression;
      }
    }
    if (segment === '0' && key === '0') return expression;
    expr += key;
  } else if (key === '.') {
    if (last === ')' || last === '%') expr += '×0.';
    else if (segment === '') expr += '0.';
    else if (segment.includes('.')) return expression;
    else expr += '.';
  } else if (isOperatorChar(key)) {
    if (last === '.') expr = expr.slice(0, -1);
    if (key === '-' && /[×÷]$/.test(expr)) {
      expr += '-';
    } else {
      let stripped = expr;
      while (isOperatorChar(stripped[stripped.length - 1] ?? '')) stripped = stripped.slice(0, -1);
      if (stripped === '' || stripped.endsWith('(')) {
        expr = key === '-' ? `${stripped}-` : stripped;
      } else {
        expr = stripped + key;
      }
    }
  } else if (key === '(') {
    let depth = 0;
    for (const ch of expr) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    if (depth >= MAX_NESTING / 2) return expression;
    if (last === '.') expr = expr.slice(0, -1);
    const prev = expr[expr.length - 1] ?? '';
    if (isDigit(prev) || prev === ')' || prev === '%') expr += '×';
    expr += '(';
  } else if (key === ')') {
    let depth = 0;
    for (const ch of expr) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    if (last === '.') expr = expr.slice(0, -1);
    const prev = expr[expr.length - 1] ?? '';
    const valueEnd = isDigit(prev) || prev === ')' || prev === '%';
    if (depth <= 0 || !valueEnd) return expression;
    expr += ')';
  } else if (key === '%') {
    if (last === '.') expr = expr.slice(0, -1);
    const prev = expr[expr.length - 1] ?? '';
    if (!(isDigit(prev) || prev === ')' || prev === '%')) return expression;
    expr += '%';
  } else {
    return expression;
  }

  return expr.length > MAX_EXPRESSION_LENGTH ? expression : expr;
}

export function repeatEquals(expression: string, result: string): string | null {
  const match = /([+\-×÷])(\d+(?:\.\d+)?%*|\.\d+%*)$/.exec(expression);
  if (!match || match.index === 0) return null;
  const before = expression.slice(0, match.index);
  let depth = 0;
  for (const ch of before) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
  }
  if (depth !== 0) return null;
  const prev = before[before.length - 1];
  if (!(isDigit(prev) || prev === ')' || prev === '%')) return null;
  return `${result}${match[1]}${match[2]}`;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatNumber(value: string): string {
  const negative = value.startsWith('-');
  const body = negative ? value.slice(1) : value;
  const [whole, frac] = body.split('.');
  return `${negative ? '-' : ''}${groupThousands(whole)}${frac !== undefined ? `.${frac}` : ''}`;
}

export function formatExpression(expression: string): string {
  let out = '';
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i];
    if (isDigit(ch) || ch === '.') {
      let j = i;
      while (j < expression.length && (isDigit(expression[j]) || expression[j] === '.')) j++;
      const [whole, frac] = expression.slice(i, j).split('.');
      out += groupThousands(whole) + (frac !== undefined ? `.${frac}` : '');
      i = j;
      continue;
    }
    if (isOperatorChar(ch)) {
      const prev = expression[i - 1] ?? '';
      const binary = isDigit(prev) || prev === ')' || prev === '%';
      out += binary ? ` ${ch} ` : ch;
    } else {
      out += ch;
    }
    i++;
  }
  return out;
}

export function toAmountRaw(value: string): string | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return null;
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const frac = (match[2] ?? '').padEnd(3, '0');
  let cents = BigInt(whole) * 100n + BigInt(frac.slice(0, 2));
  if (frac[2] >= '5') cents += 1n;
  if (cents === 0n) return null;
  const wholePart = (cents / 100n).toString();
  if (wholePart.length > 10) return null;
  const centValue = cents % 100n;
  if (centValue === 0n) return wholePart;
  return `${wholePart}.${centValue.toString().padStart(2, '0').replace(/0$/, '')}`;
}
