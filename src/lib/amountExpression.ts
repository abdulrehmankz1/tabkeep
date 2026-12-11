import { applyKey as applyNumberKey, paisasToRaw } from './amountInput';
import { evaluateLivePaisas, formatExpression } from './calculator';

export const AMOUNT_OPERATORS = ['+', '-', '×', '÷'] as const;
export const MAX_AMOUNT_EXPRESSION_LENGTH = 60;

export type AmountBlockReason =
  | 'empty'
  | 'zero'
  | 'negative'
  | 'divide_by_zero'
  | 'too_large'
  | 'invalid';

export type AmountResolution =
  | { ok: true; paisas: number; raw: string }
  | { ok: false; reason: AmountBlockReason; message: string };

const BLOCK_MESSAGES: Record<AmountBlockReason, string> = {
  empty: 'Enter an amount',
  zero: 'Amount must be above zero',
  negative: 'Result is below zero',
  divide_by_zero: "Can't divide by zero",
  too_large: 'Amount is too large',
  invalid: 'Invalid calculation',
};

function isOperator(ch: string): boolean {
  return ch !== '' && (AMOUNT_OPERATORS as readonly string[]).includes(ch);
}

function blocked(reason: AmountBlockReason): AmountResolution {
  return { ok: false, reason, message: BLOCK_MESSAGES[reason] };
}

export function hasOperator(expression: string): boolean {
  for (const ch of expression) {
    if (isOperator(ch)) return true;
  }
  return false;
}

export function applyExpressionKey(expression: string, key: string): string {
  if (key === 'clear') return '';
  if (key === 'back') return expression.slice(0, -1);

  if (isOperator(key)) {
    if (expression === '') return expression;
    let base = expression;
    if (base.endsWith('.')) base = base.slice(0, -1);
    while (isOperator(base[base.length - 1] ?? '')) base = base.slice(0, -1);
    if (base === '') return expression;
    return base + key;
  }

  if (!/^[0-9.]$/.test(key)) return expression;

  const segment = /[0-9.]*$/.exec(expression)?.[0] ?? '';
  const prefix = expression.slice(0, expression.length - segment.length);
  const next = prefix + applyNumberKey(segment, key);
  if (next.length > MAX_AMOUNT_EXPRESSION_LENGTH) return expression;
  return next;
}

const MAX_PAISAS = 999_999_999_999n;

export function resolveAmount(expression: string): AmountResolution {
  const live = evaluateLivePaisas(expression);
  if (!live.ok) {
    switch (live.error) {
      case 'empty':
        return blocked('empty');
      case 'divide_by_zero':
        return blocked('divide_by_zero');
      case 'overflow':
      case 'too_long':
        return blocked('too_large');
      default:
        return blocked('invalid');
    }
  }
  if (live.negative) return blocked('negative');
  if (live.paisas === 0n) return blocked('zero');
  if (live.paisas > MAX_PAISAS) return blocked('too_large');
  const paisas = Number(live.paisas);
  return { ok: true, paisas, raw: paisasToRaw(paisas) };
}

export function formatAmountExpression(expression: string): string {
  return formatExpression(expression).trimEnd();
}

export function toExpressionPaisas(expression: string): number {
  const resolved = resolveAmount(expression);
  return resolved.ok ? resolved.paisas : 0;
}
