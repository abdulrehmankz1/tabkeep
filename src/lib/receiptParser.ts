export interface TextBlock {
  text: string;
}

export interface OcrLine {
  text: string;
  top: number;
  left: number;
  height: number;
}

export interface OcrBlock {
  lines: OcrLine[];
}

// ML Kit groups recognized text into blocks by visual proximity, which frequently splits a
// receipt's label column ("Total") from its price column ("84.80") into separate blocks —
// scrambling the flattened `.text` reading order. Rebuild real visual rows from each line's
// bounding box instead: group lines whose vertical center overlaps into one row, then order
// left-to-right within that row.
export function reconstructText(blocks: OcrBlock[]): string {
  const lines = blocks.flatMap((b) => b.lines).filter((l) => l.text.trim().length > 0);
  if (lines.length === 0) return '';

  const sorted = [...lines].sort((a, b) => a.top - b.top);
  const rows: OcrLine[][] = [];

  for (const line of sorted) {
    const row = rows[rows.length - 1];
    const ref = row?.[0];
    const sameRow = ref && Math.abs(line.top - ref.top) < Math.max(line.height, ref.height, 1) * 0.6;
    if (row && sameRow) {
      row.push(line);
    } else {
      rows.push([line]);
    }
  }

  return rows
    .map((row) => row.sort((a, b) => a.left - b.left).map((l) => l.text).join('  '))
    .join('\n');
}

export interface ParsedReceipt {
  amountPaisas: number | null;
  merchant: string | null;
  date: Date | null;
  category: string;
}

const AMOUNT_EXCLUDE =
  /(sub[\s-]?total|total\s*(items?|qty|quantity|tax|gst|vat|discount|savings?|units?)|(tax|gst|vat|discount)\s*amount|change\s*due|tendered)/i;
const AMOUNT_KEYWORDS: { regex: RegExp; priority: number }[] = [
  {
    regex: /(grand\s*total|net\s*(total|amount|payable)|total\s*(amount|payable|due)|amount\s*(due|payable)|payable\s*amount|bill\s*amount)/i,
    priority: 3,
  },
  { regex: /\btotal\b/i, priority: 2 },
  { regex: /(amount|balance|\bnet\b)/i, priority: 1 },
];
const AMOUNT_PATTERN = /(\d(?:[\d.,]*\d)?)/g;
const DATE_TIME_NOISE = /\b\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,2}:\d{2}(:\d{2})?\b|\d{8,}/g;
const LOOKALIKE_DIGITS: Record<string, string> = {
  O: '0', o: '0', D: '0', Q: '0', S: '5', s: '5', l: '1', I: '1', i: '1', '|': '1', B: '8', Z: '2', z: '2',
};

const CATEGORY_KEYWORDS: { category: string; keywords: RegExp }[] = [
  { category: 'Food', keywords: /(restaurant|cafe|coffee|food|kitchen|bakery|biryani|pizza|burger|superstore|mart|grocery)/i },
  { category: 'Bills', keywords: /(electric|electricity|k-?electric|wapda|gas|sui|internet|wifi|ptcl|utility|bill)/i },
  { category: 'Transport', keywords: /(petrol|fuel|cng|careem|uber|indrive|filling station|pso|shell|total parco)/i },
  { category: 'Rent', keywords: /(rent|lease)/i },
];

function toLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

// Fixes OCR look-alikes (O→0, S→5, l→1…) only inside number-like tokens.
export function normalizeAmountText(line: string): string {
  return line.replace(/[A-Za-z0-9|][A-Za-z0-9|,.]*/g, (token) => {
    const prefix = token.match(/^(rs\.?|pkr)/i)?.[0] ?? '';
    const body = token.slice(prefix.length);
    const digits = body.replace(/\D/g, '').length;
    const numberLike = digits >= 2 || (digits === 1 && /[,.]/.test(body));
    if (!numberLike || !/^[\dOoDQSslIi|BZz,.]+$/.test(body)) return token;
    return prefix + body.replace(/[OoDQSslIi|BZz]/g, (c) => LOOKALIKE_DIGITS[c]);
  });
}

function toPaisas(raw: string): number | null {
  const lastDot = raw.lastIndexOf('.');
  const lastComma = raw.lastIndexOf(',');
  const lastSep = Math.max(lastDot, lastComma);
  let whole = raw;
  let frac = '';
  if (lastSep >= 0) {
    const tail = raw.slice(lastSep + 1);
    const sepChar = raw[lastSep];
    const count = raw.split(sepChar).length - 1;
    const mixed = lastDot >= 0 && lastComma >= 0;
    const isDecimal = mixed
      ? tail.length <= 2 || (sepChar === '.' && tail.length !== 3)
      : count === 1 && (sepChar === '.' || tail.length <= 2);
    if (isDecimal) {
      whole = raw.slice(0, lastSep);
      frac = tail;
    }
  }
  whole = whole.replace(/[.,]/g, '');
  if (!/^\d+$/.test(whole) || (frac !== '' && !/^\d+$/.test(frac))) return null;
  const padded = frac.padEnd(3, '0');
  let paisas = Number(whole) * 100 + Number(padded.slice(0, 2));
  if (padded[2] >= '5') paisas += 1;
  if (!Number.isSafeInteger(paisas) || paisas <= 0) return null;
  return paisas;
}

function amountsInLine(line: string): number[] {
  const cleaned = normalizeAmountText(line).replace(DATE_TIME_NOISE, ' ');
  const found: number[] = [];
  for (const m of cleaned.matchAll(AMOUNT_PATTERN)) {
    const paisas = toPaisas(m[1]);
    if (paisas !== null) found.push(paisas);
  }
  return found;
}

// Amounts sit at the right of a row, so the last number on the line is the value.
function lastAmount(line: string): number | null {
  const amounts = amountsInLine(line);
  return amounts.length ? amounts[amounts.length - 1] : null;
}

function keywordPriority(line: string): number {
  if (AMOUNT_EXCLUDE.test(line)) return 0;
  return AMOUNT_KEYWORDS.find((k) => k.regex.test(line))?.priority ?? 0;
}

export interface AmountMatch {
  amountPaisas: number | null;
  priority: number;
}

export function extractAmountDetailed(text: string): AmountMatch {
  const lines = toLines(text);
  let best: AmountMatch = { amountPaisas: null, priority: 0 };

  for (const line of lines) {
    const priority = keywordPriority(line);
    if (priority === 0 || priority < best.priority) continue;
    const amount = lastAmount(line);
    if (amount !== null) best = { amountPaisas: amount, priority };
  }
  if (best.amountPaisas !== null) return best;

  const largest = lines.flatMap(amountsInLine).reduce<number | null>((max, a) => (max === null || a > max ? a : max), null);
  return { amountPaisas: largest, priority: 0 };
}

export function extractAmount(text: string): number | null {
  return extractAmountDetailed(text).amountPaisas;
}

const MERCHANT_SKIP =
  /^(cash\s*(receipt|memo)|sales?\s*(receipt|invoice)|tax\s*invoice|invoice|receipt|bill|customer\s*copy|duplicate|original|welcome|thank\s*you|tel|phone|ph|ntn|strn|gst|date|time|cashier|order|table|token)\b/i;

export function extractMerchant(text: string): string | null {
  const candidates = toLines(text)
    .slice(0, 8)
    .map((l) => l.replace(/^welcome\s+to\s+/i, '').replace(/\s{2,}.*$/, '').trim())
    .filter((l) => {
      const letters = l.replace(/[^A-Za-z]/g, '').length;
      return l.length >= 3 && letters >= 3 && letters >= l.replace(/\s/g, '').length * 0.5;
    });
  return candidates.find((l) => !MERCHANT_SKIP.test(l)) ?? candidates[0] ?? null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function buildDate(year: number, monthIndex: number, day: number): Date | null {
  const fullYear = year < 100 ? year + 2000 : year;
  if (fullYear < 2000 || fullYear > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1) return null;
  const date = new Date(fullYear, monthIndex, day);
  return date.getMonth() === monthIndex ? date : null;
}

const DATE_PATTERNS: { regex: RegExp; parse: (m: RegExpMatchArray) => Date | null }[] = [
  {
    // 2026-07-02
    regex: /\b(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\b/,
    parse: (m) => buildDate(Number(m[1]), Number(m[2]) - 1, Number(m[3])),
  },
  {
    // 02/07/2026 day first; swaps to month first when the middle part can only be a day
    regex: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/,
    parse: (m) => {
      const a = Number(m[1]);
      const b = Number(m[2]);
      return b > 12 && a <= 12 ? buildDate(Number(m[3]), a - 1, b) : buildDate(Number(m[3]), b - 1, a);
    },
  },
  {
    // 2 Jul 2026, 02-Jul-26, 2nd July, 2026
    regex: /\b(\d{1,2})(?:st|nd|rd|th)?[\s/.-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/.,-]*(\d{2,4})\b/i,
    parse: (m) => buildDate(Number(m[3]), MONTHS.indexOf(m[2].toLowerCase()), Number(m[1])),
  },
  {
    // Jul 2, 2026
    regex: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.-]*(\d{1,2})(?:st|nd|rd|th)?[\s,-]+(\d{2,4})\b/i,
    parse: (m) => buildDate(Number(m[3]), MONTHS.indexOf(m[1].toLowerCase()), Number(m[2])),
  },
];

export function extractDate(text: string): Date | null {
  for (const { regex, parse } of DATE_PATTERNS) {
    const match = text.match(regex);
    if (match) {
      const date = parse(match);
      if (date && !Number.isNaN(date.getTime())) return date;
    }
  }
  return null;
}

export function suggestCategory(text: string): string {
  for (const { category, keywords } of CATEGORY_KEYWORDS) {
    if (keywords.test(text)) return category;
  }
  return 'Other';
}

export function parseReceiptText(text: string): ParsedReceipt {
  return {
    amountPaisas: extractAmount(text),
    merchant: extractMerchant(text),
    date: extractDate(text),
    category: suggestCategory(text),
  };
}

export type ReceiptQuality = 'ok' | 'unclear' | 'no-total';

// Too little or garbled text means a bad photo; readable text without an amount means no total.
export function assessReceipt(text: string, blocks: TextBlock[]): ReceiptQuality {
  const meaningfulChars = text.replace(/\s/g, '');
  if (blocks.length < 5 || meaningfulChars.length < 20) return 'unclear';
  const garbageChars = meaningfulChars.replace(/[a-zA-Z0-9.,\-/:₨]/g, '');
  if (garbageChars.length / meaningfulChars.length > 0.35) return 'unclear';
  return extractAmount(text) === null ? 'no-total' : 'ok';
}

export function isReceiptReadable(text: string, blocks: TextBlock[]): boolean {
  return assessReceipt(text, blocks) === 'ok';
}

export interface AmountVote {
  amountPaisas: number | null;
  confident: boolean;
}

// Weighs each pass's total by keyword strength; agreement between passes makes it confident.
export function voteAmount(matches: AmountMatch[]): AmountVote {
  const tally = new Map<number, { score: number; votes: number; priority: number }>();
  for (const { amountPaisas, priority } of matches) {
    if (amountPaisas === null) continue;
    const entry = tally.get(amountPaisas) ?? { score: 0, votes: 0, priority: 0 };
    tally.set(amountPaisas, { score: entry.score + priority + 1, votes: entry.votes + 1, priority: Math.max(entry.priority, priority) });
  }
  const ranked = [...tally.entries()].sort(
    ([, a], [, b]) => b.score - a.score || b.priority - a.priority || b.votes - a.votes,
  );
  if (ranked.length === 0) return { amountPaisas: null, confident: false };

  const [winner, stats] = ranked[0];
  const rivalVotes = Math.max(0, ...ranked.slice(1).filter(([, s]) => s.priority >= 2).map(([, s]) => s.votes));
  const confident = stats.priority >= 2 && stats.votes > rivalVotes && (stats.votes >= 2 || matches.length === 1);
  return { amountPaisas: winner, confident };
}
