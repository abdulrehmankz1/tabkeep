import { applyExpressionKey, resolveAmount } from '../lib/amountExpression';
import { paisasToRaw, rawToPaisas } from '../lib/amountInput';
import { applyKey as calcKey, evaluate, evaluateLive, formatExpression, toAmountRaw } from '../lib/calculator';
import { extractAmount, extractAmountDetailed } from '../lib/receiptParser';
import { formatAmount } from '../lib/money';
import { CURRENCIES } from '../data/currencies';

const type = (s: string) => [...s].reduce((e, k) => applyExpressionKey(e, k), '');
const paisas = (s: string) => {
  const r = resolveAmount(type(s));
  return r.ok ? r.paisas : r.reason;
};

describe('typed amounts', () => {
  it.each([
    ['100000', 10000000],
    ['150000', 15000000],
    ['200000', 20000000],
    ['1000000', 100000000],
    ['99999999', 9999999900],
    ['150.5', 15050],
    ['0.01', 1],
    ['0.1', 10],
    ['1.15', 115],
    ['19.99', 1999],
  ])('%s', (s, p) => expect(paisas(s)).toBe(p));

  it('limits whole digits to 10 and decimals to 2', () => {
    expect(type('12345678901')).toBe('1234567890');
    expect(type('1.234')).toBe('1.23');
    expect(paisas('9999999999')).toBe(999999999900);
  });

  it('leading zeros', () => {
    expect(type('007')).toBe('7');
    expect(type('000')).toBe('0');
    expect(paisas('0')).toBe('zero');
    expect(type('.5')).toBe('0.5');
  });

  it('operators after expression with decimals', () => {
    expect(type('1.+2')).toBe('1+2');
    expect(type('1.5.5')).toBe('1.55');
  });
});

describe('expressions', () => {
  it('chain', () => {
    expect(paisas('100000+50000×2-25000÷4')).toBe((100000 + 100000 - 6250) * 100);
  });
  it('100000+100000 = 200000', () => expect(paisas('100000+100000')).toBe(20000000));
  it('precedence', () => expect(paisas('2+3×4')).toBe(1400));
  it('double operators replace', () => {
    expect(type('5++3')).toBe('5+3');
    expect(type('5+×3')).toBe('5×3');
    expect(type('+5')).toBe('5');
    expect(type('-5')).toBe('5');
  });
  it('trailing operator ignored', () => expect(paisas('5+')).toBe(500));
  it('divide by zero', () => expect(paisas('5÷0')).toBe('divide_by_zero'));
  it('negative result', () => expect(paisas('5-10')).toBe('negative'));
  it('zero result', () => expect(paisas('5-5')).toBe('zero'));
  it('half-up paisa rounding', () => {
    expect(paisas('1÷8')).toBe(13);
    expect(paisas('1÷200')).toBe(1);
    expect(paisas('1÷3')).toBe(33);
    expect(paisas('2÷3')).toBe(67);
    expect(paisas('201÷200')).toBe(101);
    expect(paisas('0.004')).toBe('zero');
    expect(paisas('10÷4')).toBe(250);
  });
  it('no float drift', () => {
    expect(paisas('0.1+0.2')).toBe(30);
    expect(paisas('1.1×3')).toBe(330);
    expect(paisas('4.35×100')).toBe(43500);
  });
  it('above limit is blocked', () => {
    expect(paisas('9999999999+1')).toBe('too_large');
    expect(paisas('9999999999×9999999999')).toBe('too_large');
    expect(paisas('9999999999')).toBe(999999999900);
  });
  it('very long input is capped', () => {
    expect(type('1+'.repeat(100)).length).toBeLessThanOrEqual(60);
    expect(type('9'.repeat(200)).length).toBeLessThanOrEqual(10);
  });
  it('backspace through an expression', () => {
    let e = type('100000+50000×2');
    const seen: string[] = [];
    while (e) {
      seen.push(e);
      e = applyExpressionKey(e, 'back');
    }
    expect(seen.length).toBe(14);
    expect(e).toBe('');
    expect(resolveAmount(e).ok).toBe(false);
  });
  it('backspace to operator keeps prior value', () => {
    expect(paisas('100000+5')).toBe(10000500);
    const e = applyExpressionKey(type('100000+5'), 'back');
    expect(resolveAmount(e)).toMatchObject({ ok: true, paisas: 10000000 });
  });
  it('clear', () => expect(applyExpressionKey('1+2', 'clear')).toBe(''));
  it('parentheses and percent in calculator evaluate', () => {
    expect(evaluate('(1+2)×3')).toMatchObject({ ok: true, value: '9' });
    expect(evaluate('200+10%')).toMatchObject({ ok: true, value: '220' });
  });
});

describe('display equals saved', () => {
  it.each([
    '100000', '150000', '200000', '1000000', '99999999', '150.5', '100000+100000', '100000+50000×2-25000÷4', '1÷3', '1.005',
  ])('%s', (s) => {
    const r = resolveAmount(type(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const shown = formatAmount(r.paisas);
    expect(rawToPaisas(r.raw)).toBe(r.paisas);
    const parsedBack = Number(shown.replace(/^-?[^0-9]*/, '').replace(/,/g, ''));
    expect(Math.round(parsedBack * 100)).toBe(r.paisas);
  });
});

describe('edit round trip', () => {
  it('paisasToRaw -> resolve is identity', () => {
    for (const p of [1, 5, 10, 99, 100, 101, 15050, 15005, 15000000, 20000000, 100000000, 9999999900, 999999999999, 123456789, 7]) {
      const raw = paisasToRaw(p);
      const r = resolveAmount(raw);
      expect(r).toMatchObject({ ok: true, paisas: p });
    }
  });
  it('random values do not drift', () => {
    for (let i = 0; i < 5000; i++) {
      const p = Math.floor(Math.random() * 1e12) + 1;
      const r = resolveAmount(paisasToRaw(p));
      expect(r).toMatchObject({ ok: true, paisas: p });
    }
  });
  it('rawToPaisas exact for two-decimals', () => {
    for (let c = 1; c < 100000; c += 7) {
      expect(rawToPaisas(paisasToRaw(c))).toBe(c);
    }
  });
});

describe('formatAmount per currency', () => {
  it('PKR', () => {
    expect(formatAmount(15000000)).toBe('Rs. 1,50,000');
    expect(formatAmount(9999999900)).toBe('Rs. 9,99,99,999');
    expect(formatAmount(15050)).toBe('Rs. 150.50');
    expect(formatAmount(5)).toBe('Rs. 0.05');
    expect(formatAmount(-100)).toBe('-Rs. 1');
  });
  it('all currencies produce stable output', () => {
    expect(CURRENCIES.length).toBeGreaterThan(0);
    for (const c of CURRENCIES) {
      const out = (1234567.5).toLocaleString(c.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      expect(out).toMatch(/\d/);
    }
  });
});

describe('receipt text', () => {
  it('Indian grouping', () => expect(extractAmount('Total Rs 1,50,000.50')).toBe(15000050));
  it('plain grouping', () => expect(extractAmount('TOTAL 150,000')).toBe(15000000));
  it('western grouping decimals', () => expect(extractAmount('Total: 1,500,000.75')).toBe(150000075));
  it('european 1.500,00', () => expect(extractAmount('Total 1.500,00')).toBe(150000));
  it('european 12.345,67', () => expect(extractAmount('Total 12.345,67')).toBe(1234567));
  it('decimal comma 84,50', () => expect(extractAmount('Total 84,50')).toBe(8450));
  it('prefers total over subtotal and tax', () => {
    const t = 'Subtotal 1,000.00\nTax 160.00\nGST Amount 160.00\nTotal 1,160.00\nCash 2,000.00\nChange Due 840.00';
    expect(extractAmount(t)).toBe(116000);
  });
  it('grand total beats total', () => {
    expect(extractAmount('Total 100.00\nGrand Total 118.00')).toBe(11800);
  });
  it('subtotal only falls back to largest', () => {
    expect(extractAmountDetailed('Subtotal 500.00').amountPaisas).toBe(50000);
  });
  it('rounding half up on 3rd decimal', () => {
    expect(extractAmount('Total 1.005')).toBe(101);
    expect(extractAmount('Total 10.994')).toBe(1099);
  });
  it('mixed separators', () => {
    expect(extractAmount('Total 1.500.000,50')).toBe(150000050);
    expect(extractAmount('Total 1,00,000.5')).toBe(10000050);
    expect(extractAmount('Total Rs.1,50,000')).toBe(15000000);
  });
  it('ignores dates and phone numbers', () => {
    expect(extractAmount('Tel 03001234567\n12/03/2026 10:45\nTotal 450.00')).toBe(45000);
  });
});

describe('formatExpression grouping', () => {
  it('groups', () => expect(formatExpression('100000+50000')).toBe('100,000 + 50,000'));
});

const calcType = (s: string) => [...s].reduce((e, k) => calcKey(e, k), '');

describe('four operations', () => {
  it.each([
    ['100000+100000', 200000],
    ['150000-50000', 100000],
    ['50000×4', 200000],
    ['1000000÷4', 250000],
    ['99999999+1', 100000000],
    ['100000+50000×2-25000÷4', 193750],
    ['100000-50000+25000×2', 100000],
    ['200000÷8÷5', 5000],
    ['1000÷3', 333.33],
    ['2000÷3', 666.67],
    ['100÷8', 12.5],
    ['1÷8', 0.13],
    ['100000×1.5', 150000],
    ['0.1×3', 0.3],
    ['250000-0.01', 249999.99],
    ['1234.56×100', 123456],
    ['999999×999', 998999001],
    ['9999999999-9999999998', 1],
  ])('%s = %s', (s, v) => {
    const r = resolveAmount(type(s));
    expect(r).toMatchObject({ ok: true, paisas: Math.round(v * 100) });
  });

  it('keypad (add-expense) and standalone calculator agree', () => {
    const exprs = ['100000+100000', '100000+50000×2-25000÷4', '1000÷3', '2000÷3', '0.1+0.2', '99999999×2', '5-10', '5÷0', '100÷8', '7÷2×2'];
    for (const s of exprs) {
      const viaKeypad = resolveAmount(type(s));
      const live = evaluateLive(calcType(s));
      if (viaKeypad.ok) {
        expect(live.ok).toBe(true);
        if (live.ok) expect(toAmountRaw(live.value)).toBe(viaKeypad.raw);
      } else if (!live.ok) {
        expect(live.error).toBeDefined();
      } else {
        expect(live.value.startsWith('-') || toAmountRaw(live.value) === null).toBe(true);
      }
    }
  });

  it('randomised chains: resolved paisas equals exact rational rounding', () => {
    const ops = ['+', '-', '×', '÷'];
    for (let i = 0; i < 500; i++) {
      let s = String(1 + Math.floor(Math.random() * 999999));
      const n = 1 + Math.floor(Math.random() * 4);
      for (let j = 0; j < n; j++) s += ops[Math.floor(Math.random() * 4)] + String(1 + Math.floor(Math.random() * 9999));
      const r = resolveAmount(type(s));
      const ev = evaluate(type(s));
      if (!ev.ok || ev.value.startsWith('-')) continue;
      const raw = toAmountRaw(ev.value);
      if (raw === null) continue;
      expect(r).toMatchObject({ ok: true, raw, paisas: rawToPaisas(raw) });
    }
  });
});
