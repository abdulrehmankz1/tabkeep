import {
  assessReceipt,
  extractAmount,
  extractAmountDetailed,
  extractDate,
  extractMerchant,
  isReceiptReadable,
  normalizeAmountText,
  OcrBlock,
  parseReceiptText,
  reconstructText,
  suggestCategory,
  voteAmount,
} from '../lib/receiptParser';

const SUPERSTORE_RECEIPT = `
Al-Fatah Superstore
Gulberg Branch, Lahore
02/07/2026  14:32
Bread                  120.00
Milk 1.5L              350.00
Eggs (dozen)            280.00
Cooking Oil            1200.00
Subtotal               1950.00
Discount                -50.00
Total                  1900.00
Cash Rs. 2000
Change    100
Thank you for shopping
`;

const RESTAURANT_RECEIPT = `
Cafe Zouk
DHA Phase 5, Lahore
Table 4
2 Jul 2026
1x Chicken Karahi        850
1x Naan (2pcs)            80
1x Soft Drink              120
Grand Total: Rs. 1,050
`;

const ELECTRICITY_BILL = `
K-ELECTRIC
Consumer No: 12345678
Billing Month: June 2026
Units Consumed: 320
Amount Due: Rs. 8,450
Due Date: 15-07-2026
`;

const PETROL_RECEIPT = `
Shell Pakistan
Ferozepur Road Filling Station
30-06-2026 09:15
Petrol Premium
Litres: 5.00
Amount: 1,450.00
`;

const BLURRY_RECEIPT = `
%%##@@ ??!!
&&**
`;

const NO_KEYWORD_RECEIPT = `
Corner Store
Main Boulevard
30-06-2026
Item A                    150.00
Item B                    620.00
1450.00
`;

describe('extractAmount', () => {
  it('picks the total line over line items', () => {
    expect(extractAmount(SUPERSTORE_RECEIPT)).toBe(190000);
  });

  it('handles "Grand Total" keyword with currency prefix', () => {
    expect(extractAmount(RESTAURANT_RECEIPT)).toBe(105000);
  });

  it('handles "Amount Due" keyword', () => {
    expect(extractAmount(ELECTRICITY_BILL)).toBe(845000);
  });

  it('handles a bare "Amount:" keyword line', () => {
    expect(extractAmount(PETROL_RECEIPT)).toBe(145000);
  });

  it('falls back to the largest number when no keyword line matches', () => {
    expect(extractAmount(NO_KEYWORD_RECEIPT)).toBe(145000);
  });

  it('returns null when there is no numeric amount', () => {
    expect(extractAmount('no numbers here at all')).toBeNull();
  });
});

describe('extractMerchant', () => {
  it('uses the first meaningful line as the merchant name', () => {
    expect(extractMerchant(SUPERSTORE_RECEIPT)).toBe('Al-Fatah Superstore');
    expect(extractMerchant(RESTAURANT_RECEIPT)).toBe('Cafe Zouk');
  });
});

describe('extractDate', () => {
  it('parses dd/mm/yyyy', () => {
    const date = extractDate(SUPERSTORE_RECEIPT);
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(6);
    expect(date?.getDate()).toBe(2);
  });

  it('parses "2 Jul 2026" style dates', () => {
    const date = extractDate(RESTAURANT_RECEIPT);
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(6);
    expect(date?.getDate()).toBe(2);
  });

  it('parses dd-mm-yyyy', () => {
    const date = extractDate(ELECTRICITY_BILL);
    expect(date?.getDate()).toBe(15);
    expect(date?.getMonth()).toBe(6);
  });

  it('returns null when no date pattern is present', () => {
    expect(extractDate('no dates in this text')).toBeNull();
  });
});

describe('suggestCategory', () => {
  it('detects Food from grocery/restaurant keywords', () => {
    expect(suggestCategory(SUPERSTORE_RECEIPT)).toBe('Food');
    expect(suggestCategory(RESTAURANT_RECEIPT)).toBe('Food');
  });

  it('detects Bills from utility keywords', () => {
    expect(suggestCategory(ELECTRICITY_BILL)).toBe('Bills');
  });

  it('detects Transport from fuel keywords', () => {
    expect(suggestCategory(PETROL_RECEIPT)).toBe('Transport');
  });

  it('falls back to Other when nothing matches', () => {
    expect(suggestCategory('random text with no category hints 123')).toBe('Other');
  });
});

describe('isReceiptReadable', () => {
  function blocksFor(text: string) {
    return text
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ text }));
  }

  it('accepts a clear receipt with enough text blocks and a valid amount', () => {
    expect(isReceiptReadable(SUPERSTORE_RECEIPT, blocksFor(SUPERSTORE_RECEIPT))).toBe(true);
  });

  it('rejects text with too few blocks', () => {
    expect(isReceiptReadable('Total 100', blocksFor('Total 100'))).toBe(false);
  });

  it('rejects garbled OCR output', () => {
    expect(isReceiptReadable(BLURRY_RECEIPT, blocksFor(BLURRY_RECEIPT))).toBe(false);
  });

  it('rejects text with enough blocks but no discernible amount', () => {
    const text = 'Line one\nLine two\nLine three\nLine four\nLine five\nLine six';
    expect(isReceiptReadable(text, blocksFor(text))).toBe(false);
  });
});

describe('reconstructText', () => {
  // Simulates ML Kit splitting a two-column receipt (labels vs. prices) into separate blocks —
  // the exact failure mode that misread "Total 84.80" as a lone "8480".
  const TWO_COLUMN_BLOCKS: OcrBlock[] = [
    {
      lines: [
        { text: 'CASH RECEIPT', top: 10, left: 20, height: 20 },
        { text: 'Total', top: 300, left: 20, height: 20 },
        { text: 'Sub-total', top: 340, left: 20, height: 20 },
        { text: 'Balance', top: 380, left: 20, height: 20 },
      ],
    },
    {
      lines: [
        { text: '84.80', top: 302, left: 300, height: 20 },
        { text: '76.80', top: 341, left: 300, height: 20 },
        { text: '84.80', top: 379, left: 300, height: 20 },
      ],
    },
  ];

  it('merges label and price columns into the same row, ordered left-to-right', () => {
    const text = reconstructText(TWO_COLUMN_BLOCKS);
    const lines = text.split('\n');
    expect(lines).toContain('Total  84.80');
    expect(lines).toContain('Sub-total  76.80');
    expect(lines).toContain('Balance  84.80');
  });

  it('keeps rows in top-to-bottom order regardless of block order', () => {
    const text = reconstructText(TWO_COLUMN_BLOCKS);
    const lines = text.split('\n');
    expect(lines[0]).toBe('CASH RECEIPT');
    expect(lines.indexOf('Total  84.80')).toBeLessThan(lines.indexOf('Sub-total  76.80'));
    expect(lines.indexOf('Sub-total  76.80')).toBeLessThan(lines.indexOf('Balance  84.80'));
  });

  it('extracts the correct total once rows are reconstructed', () => {
    const text = reconstructText(TWO_COLUMN_BLOCKS);
    expect(extractAmount(text)).toBe(8480);
  });

  it('would have misread the amount without reconstruction (regression check)', () => {
    // A receipt number sitting in the label column with the true total isolated in the price
    // column: block order alone would let the unrelated "48210" get mistaken for the amount.
    const blocks: OcrBlock[] = [
      {
        lines: [
          { text: 'Receipt #48210', top: 10, left: 20, height: 20 },
          { text: 'Total', top: 300, left: 20, height: 20 },
        ],
      },
      { lines: [{ text: '84.80', top: 302, left: 300, height: 20 }] },
    ];

    const flattened = blocks.flatMap((b) => b.lines.map((l) => l.text)).join('\n');
    expect(extractAmount(flattened)).not.toBe(8480);

    const reconstructed = reconstructText(blocks);
    expect(extractAmount(reconstructed)).toBe(8480);
  });

  it('returns an empty string for no blocks', () => {
    expect(reconstructText([])).toBe('');
  });
});

describe('parseReceiptText integration', () => {
  it('correctly parses a reconstructed two-column receipt end to end', () => {
    const text = reconstructText([
      {
        lines: [
          { text: 'Cafe Zouk', top: 10, left: 20, height: 20 },
          { text: 'Total', top: 200, left: 20, height: 20 },
        ],
      },
      {
        lines: [{ text: 'Rs. 1,050', top: 202, left: 300, height: 20 }],
      },
    ]);
    const parsed = parseReceiptText(text);
    expect(parsed.amountPaisas).toBe(105000);
    expect(parsed.merchant).toBe('Cafe Zouk');
    expect(parsed.category).toBe('Food');
  });
});

describe('extractAmount accuracy', () => {
  it('prefers GRAND TOTAL over a later plain Total line', () => {
    expect(extractAmount('Total 1,000.00\nGST 170.00\nGrand Total 1,170.00\nTotal items 3')).toBe(117000);
  });

  it('prefers NET / AMOUNT DUE lines over a total before discount', () => {
    expect(extractAmount('Total 2,000\nDiscount 200\nNet Payable 1,800')).toBe(180000);
    expect(extractAmount('Total 5,000\nAmount Due 4,750')).toBe(475000);
  });

  it('ignores subtotal, tax, discount and item-count lines', () => {
    const text = 'Subtotal 900.00\nTotal Tax 153.00\nTotal Discount 50.00\nTotal Qty 4\nTotal 1,003.00';
    expect(extractAmount(text)).toBe(100300);
  });

  it('takes the last number on a total line', () => {
    expect(extractAmount('Total (incl. 17% GST)  3 items  1,250.00')).toBe(125000);
  });

  it('reads Rs / PKR / ₨ prefixes with or without spaces', () => {
    expect(extractAmount('Total Rs.1,050')).toBe(105000);
    expect(extractAmount('TOTAL PKR 2,499.50')).toBe(249950);
    expect(extractAmount('Total ₨ 640')).toBe(64000);
  });

  it('handles lakh-style and western thousands separators', () => {
    expect(extractAmount('Grand Total 1,05,000')).toBe(10500000);
    expect(extractAmount('Grand Total 105,000.75')).toBe(10500075);
  });

  it('treats a comma before two digits as a decimal point', () => {
    expect(extractAmount('Total 84,80')).toBe(8480);
  });

  it('fixes OCR look-alike characters inside amounts', () => {
    expect(extractAmount('TOTAL 1,O5O.OO')).toBe(105000);
    expect(extractAmount('Total Rs. 2S0')).toBe(25000);
    expect(extractAmount('Total l,2OO')).toBe(120000);
  });

  it('does not take dates, times or long ids as the fallback amount', () => {
    expect(extractAmount('Corner Shop\n28/11/2026 21:45\nRef 1234567890\nItem 350.00')).toBe(35000);
  });

  it('reports keyword priority for strong vs weak matches', () => {
    expect(extractAmountDetailed('Grand Total 500').priority).toBe(3);
    expect(extractAmountDetailed('Total 500').priority).toBe(2);
    expect(extractAmountDetailed('Balance 500').priority).toBe(1);
    expect(extractAmountDetailed('Item 500').priority).toBe(0);
  });
});

describe('normalizeAmountText', () => {
  it('leaves ordinary words untouched', () => {
    expect(normalizeAmountText('Total Sales Bill')).toBe('Total Sales Bill');
    expect(normalizeAmountText('Milk 1.5L')).toBe('Milk 1.5L');
  });

  it('converts look-alikes only in digit-heavy tokens', () => {
    expect(normalizeAmountText('Rs.1O5O')).toBe('Rs.1050');
    expect(normalizeAmountText('Table B2')).toBe('Table B2');
  });
});

describe('extractMerchant accuracy', () => {
  it('skips generic receipt headers', () => {
    expect(extractMerchant('CASH RECEIPT\nSavour Foods\nBlue Area')).toBe('Savour Foods');
    expect(extractMerchant('Tax Invoice\nImtiaz Super Market')).toBe('Imtiaz Super Market');
  });

  it('skips number-heavy lines and strips "Welcome to"', () => {
    expect(extractMerchant('0423-5761234\nWelcome to Gourmet Bakers')).toBe('Gourmet Bakers');
  });

  it('drops a right-hand column joined onto the first row', () => {
    expect(extractMerchant('Hot Spot Cafe  Inv# 2231')).toBe('Hot Spot Cafe');
  });
});

describe('extractDate accuracy', () => {
  function ymd(date: Date | null) {
    return date ? [date.getFullYear(), date.getMonth() + 1, date.getDate()] : null;
  }

  it('parses ISO yyyy/mm/dd', () => {
    expect(ymd(extractDate('2026/11/28 10:00'))).toEqual([2026, 11, 28]);
  });

  it('swaps to month-first when the middle part is only valid as a day', () => {
    expect(ymd(extractDate('11/28/2026'))).toEqual([2026, 11, 28]);
  });

  it('parses dd-MMM-yy and "Nov 28, 2026"', () => {
    expect(ymd(extractDate('Date: 28-Nov-26'))).toEqual([2026, 11, 28]);
    expect(ymd(extractDate('Nov 28, 2026'))).toEqual([2026, 11, 28]);
    expect(ymd(extractDate('28th November 2026'))).toEqual([2026, 11, 28]);
  });

  it('rejects impossible dates', () => {
    expect(extractDate('31/02/2026')).toBeNull();
  });
});

describe('assessReceipt', () => {
  const blocks = (n: number) => Array.from({ length: n }, () => ({ text: 'x' }));

  it('flags too little text as unclear', () => {
    expect(assessReceipt('Total 100', blocks(2))).toBe('unclear');
  });

  it('flags garbled text as unclear', () => {
    expect(assessReceipt('%%##@@ ??!! &&** ~~^^ %%##@@ ??!!', blocks(6))).toBe('unclear');
  });

  it('flags readable text without an amount as no-total', () => {
    expect(assessReceipt('Line one\nLine two\nLine three\nLine four\nLine five', blocks(5))).toBe('no-total');
  });

  it('accepts a clear receipt', () => {
    expect(assessReceipt(SUPERSTORE_RECEIPT, blocks(12))).toBe('ok');
  });
});

describe('voteAmount', () => {
  it('is confident when passes agree on a strong total', () => {
    expect(voteAmount([
      { amountPaisas: 117050, priority: 3 },
      { amountPaisas: 117050, priority: 3 },
      { amountPaisas: 117050, priority: 2 },
    ])).toEqual({ amountPaisas: 117050, confident: true });
  });

  it('lets the majority win over a single misread and stays exact to the paisa', () => {
    expect(voteAmount([
      { amountPaisas: 117050, priority: 3 },
      { amountPaisas: 117650, priority: 3 },
      { amountPaisas: 117050, priority: 3 },
    ])).toEqual({ amountPaisas: 117050, confident: true });
  });

  it('is not confident when two strong reads disagree evenly', () => {
    const vote = voteAmount([
      { amountPaisas: 50000, priority: 2 },
      { amountPaisas: 58000, priority: 2 },
    ]);
    expect(vote.confident).toBe(false);
  });

  it('prefers a keyword total over a weak fallback number', () => {
    expect(voteAmount([
      { amountPaisas: 999900, priority: 0 },
      { amountPaisas: 84500, priority: 3 },
    ]).amountPaisas).toBe(84500);
  });

  it('is not confident about fallback-only amounts', () => {
    expect(voteAmount([
      { amountPaisas: 145000, priority: 0 },
      { amountPaisas: 145000, priority: 0 },
    ])).toEqual({ amountPaisas: 145000, confident: false });
  });

  it('ignores passes with no amount and returns null when none found', () => {
    expect(voteAmount([{ amountPaisas: null, priority: 0 }])).toEqual({ amountPaisas: null, confident: false });
    expect(voteAmount([{ amountPaisas: null, priority: 0 }, { amountPaisas: 2000, priority: 2 }]).amountPaisas).toBe(2000);
  });
});
