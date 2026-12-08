import { resetGroqRateLimiter } from '../lib/groqRateLimiter';
import { buildPrompt, parseGroqContent, readLogSheetWithGroq } from '../lib/logSheetGroq';
import { countFlags, resolveStructuredSheet, StructuredCellRow } from '../lib/logSheetParser';

jest.mock('../lib/orientImage', () => ({ releaseImage: jest.fn(), deleteTempImage: jest.fn() }));

jest.mock('expo-image-manipulator', () => {
  const ref = { saveAsync: jest.fn(async () => ({ uri: 'file://small.jpg', base64: 'QUJD', width: 1600, height: 1200 })) };
  const ctx = { resize: () => ctx, renderAsync: async () => ref };
  return { ImageManipulator: { manipulate: () => ctx }, SaveFormat: { JPEG: 'jpeg' } };
});

const headerBag = (h: Record<string, string>) => ({ get: (name: string) => h[name.toLowerCase()] ?? null });

const reply = (content: string, status = 200, headers: Record<string, string> = {}, extra: { finish?: string; error?: string } = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: headerBag(headers),
    json: async () => ({
      choices: [{ message: { content }, finish_reason: extra.finish ?? 'stop' }],
      usage: { total_tokens: 2800, completion_tokens: 677 },
    }),
    text: async () => JSON.stringify({ error: { message: extra.error ?? '', type: 'tokens', code: 'rate_limit_exceeded' } }),
  }) as unknown as Response;

const validRows = 'Month of June-2025\n4460|44525\n1|4460.5|44525.92\n2|4461|44530';

const SHEET = [
  'Month of June-2025',
  '4460|44523.92',
  '1|4460.5|44525.92|0|0|0|Warm-up',
  '2|4461| 44530 |||25',
  '03|4461.5|44532',
  '4|4462|44534.5|0|o|0|',
].join('\n');

const OTPM_429 =
  'Rate limit reached for model `qwen/qwen3.8-27b` on output tokens per minute (OTPM): Limit 1000, Used 591, Requested 950. Please try again in 32.46s.';
const OTPM_TOO_LARGE = 'Request too large for model `qwen/qwen3.8-27b` on output tokens per minute (OTPM): Limit 1000, Requested 3724';

describe('parseGroqContent', () => {
  it('parses the compact pipe format', () => {
    const read = parseGroqContent(SHEET);
    expect(read?.headerText).toBe('Month of June-2025');
    expect(read?.truncated).toBe(false);
    expect(read?.rows).toHaveLength(4);
    expect(read?.rows[0]).toEqual({
      date: '1',
      rhPresent: '4460.5',
      rhPrevious: '4460',
      rhDiff: null,
      kwhPresent: '44525.92',
      kwhPrevious: '44523.92',
      kwhDiff: null,
      diesel: '0',
      maintenance: '0',
      cost: '0',
      remarks: 'Warm-up',
    });
    expect(read?.rows[1]).toMatchObject({ date: '2', kwhPresent: '44530', diesel: null, maintenance: null, cost: '25', remarks: null, rhPrevious: null });
    expect(read?.rows[2]).toMatchObject({ date: '3', rhPresent: '4461.5', diesel: null, remarks: null });
    expect(read?.rows[3]).toMatchObject({ maintenance: 'o', remarks: null });
  });

  it('skips chatter, fences and separator lines', () => {
    const read = parseGroqContent('```\nJune 2025\n|---|---|\nHere you go:\n| 1 | 4460.5 | 44525.92 |\nTotal|9|9\n```');
    expect(read?.headerText).toBe('June 2025');
    expect(read?.rows).toHaveLength(1);
    expect(read?.rows[0]).toMatchObject({ date: '1', rhPresent: '4460.5', kwhPresent: '44525.92' });
  });

  it('drops the cut-off last line of a truncated reply', () => {
    const read = parseGroqContent(`${SHEET}\n5|446`, { truncated: true });
    expect(read?.truncated).toBe(true);
    expect(read?.rows.map((r) => r.date)).toEqual(['1', '2', '3', '4']);
  });

  it('returns user-defined columns after Remarks', () => {
    const extraColumns = [
      { id: 'fuel', label: 'Fuel' },
      { id: 'op', label: 'Operator' },
    ];
    const read = parseGroqContent('June\n4460|44525\n1|4460.5|44525.92|0|0|0||12|Ali\n2|4461|44530|0|0|0|ok|8', { extraColumns });
    expect(read?.rows[0].remarks).toBeNull();
    expect(read?.rows[0].extra).toEqual({ fuel: '12', op: 'Ali' });
    expect(read?.rows[1].extra).toEqual({ fuel: '8', op: null });
    expect(buildPrompt(extraColumns)).toContain('Cost|Remarks|Fuel|Operator');
  });

  it('accepts a full 11-column row when the model ignores the compact layout', () => {
    const read = parseGroqContent('June\n1|4460.5|4460|0.5|44525.92|44523.92|2|0|0|0|Warm-up');
    expect(read?.rows[0]).toMatchObject({ rhPrevious: '4460', rhDiff: '0.5', kwhDiff: '2', remarks: 'Warm-up' });
  });

  it('ignores echoed template lines when looking for the previous values', () => {
    const read = parseGroqContent(
      'Month of June-2025\nPrevious R/H|Previous amount\nday|Present R/H|Present amount|Benefit\n4460|44523.92\n1|4460.5|44525.92',
    );
    expect(read?.rows[0]).toMatchObject({ rhPrevious: '4460', kwhPrevious: '44523.92' });
  });

  it('accepts look-alike digits in the previous values but never a template line', () => {
    expect(parseGroqContent('June\n446O|44523.92\n1|4460.5|44525.92')?.rows[0].rhPrevious).toBe('446O');
    const echoed = parseGroqContent('June\nday|Present R/H|Present amount\n1|4460.5|44525.92');
    expect(echoed?.rows[0]).toMatchObject({ rhPrevious: null, kwhPrevious: null });
  });

  it('returns null without data rows', () => {
    expect(parseGroqContent('Sorry, I cannot read this.')).toBeNull();
    expect(parseGroqContent(undefined)).toBeNull();
  });

  it('feeds resolveStructuredSheet with bare days and the header month', () => {
    const read = parseGroqContent(SHEET)!;
    const draft = resolveStructuredSheet(read.rows, read.headerText, new Date(2026, 0, 1));
    expect(draft?.month).toBe('2025-06');
    expect(draft?.rows.map((r) => r.date)).toEqual(['2025-06-01', '2025-06-02', '2025-06-03', '2025-06-04']);
    expect(draft?.rows[0].rhPrevious).toBe(4460);
  });
});

describe('readLogSheetWithGroq', () => {
  const fetchMock = jest.fn();
  const savedKey = process.env.EXPO_PUBLIC_GROQ_API_KEY;

  beforeEach(() => {
    fetchMock.mockReset();
    resetGroqRateLimiter();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.EXPO_PUBLIC_GROQ_API_KEY = 'test-key';
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_GROQ_API_KEY = savedKey;
  });

  it('sends a compact plain-text request and returns rows', async () => {
    fetchMock.mockResolvedValue(reply(SHEET));
    const result = await readLogSheetWithGroq('file://sheet.jpg');
    if (!result.ok) throw new Error(result.reason);
    expect(result.read.rows).toHaveLength(4);
    expect(result.read.headerText).toBe('Month of June-2025');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    const body = JSON.parse(init.body);
    expect(body.temperature).toBe(0);
    expect(body.max_tokens).toBe(950);
    expect(body.response_format).toBeUndefined();
    expect(body.messages[0].content[0].text).toContain('day|Present R/H|Present amount|Benefit|Maintenance|Cost|Remarks');
    expect(body.messages[0].content[1].image_url.url).toBe('data:image/jpeg;base64,QUJD');
    expect(init.headers.Authorization).toBe('Bearer test-key');
  });

  it('flags a reply cut off by max_tokens', async () => {
    fetchMock.mockResolvedValue(reply(`${SHEET}\n5|44`, 200, {}, { finish: 'length' }));
    const result = await readLogSheetWithGroq('file://sheet.jpg');
    if (!result.ok) throw new Error(result.reason);
    expect(result.read.truncated).toBe(true);
    expect(result.read.rows).toHaveLength(4);
  });

  it('reports bad-response for an unreadable reply', async () => {
    fetchMock.mockResolvedValueOnce(reply('I cannot help with that.'));
    expect(await readLogSheetWithGroq('file://sheet.jpg')).toEqual({ ok: false, reason: 'bad-response' });
  });

  it('treats an OTPM "Request too large" as a non-retryable bad response', async () => {
    fetchMock.mockResolvedValue(reply('', 413, { 'x-should-retry': 'false' }, { error: OTPM_TOO_LARGE }));
    expect(await readLogSheetWithGroq('file://sheet.jpg')).toEqual({ ok: false, reason: 'bad-response' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports network for a thrown fetch or a server error', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Network request failed'));
    expect(await readLogSheetWithGroq('file://sheet.jpg')).toEqual({ ok: false, reason: 'network' });
    resetGroqRateLimiter();
    fetchMock.mockResolvedValueOnce(reply('', 503));
    expect(await readLogSheetWithGroq('file://sheet.jpg')).toEqual({ ok: false, reason: 'network' });
  });

  it('frees the encoded image and deletes its temp JPEG', async () => {
    const { releaseImage, deleteTempImage } = jest.requireMock('../lib/orientImage');
    releaseImage.mockClear();
    deleteTempImage.mockClear();
    fetchMock.mockResolvedValue(reply(SHEET));
    await readLogSheetWithGroq('file://sheet.jpg');
    expect(releaseImage).toHaveBeenCalledTimes(2);
    expect(deleteTempImage).toHaveBeenCalledWith('file://small.jpg');
  });

  it('returns cancelled without calling fetch when already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await readLogSheetWithGroq('file://sheet.jpg', { signal: controller.signal })).toEqual({ ok: false, reason: 'cancelled' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns cancelled when aborted mid-request', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('Aborted')))),
    );
    const pending = readLogSheetWithGroq('file://sheet.jpg', { signal: controller.signal });
    await new Promise((r) => setTimeout(r, 0));
    controller.abort();
    expect(await pending).toEqual({ ok: false, reason: 'cancelled' });
  });

  it('reports no-key without calling fetch when the key is missing', async () => {
    delete process.env.EXPO_PUBLIC_GROQ_API_KEY;
    expect(await readLogSheetWithGroq('file://sheet.jpg')).toEqual({ ok: false, reason: 'no-key' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('rate limits', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('counts down a short retry-after and retries once', async () => {
      fetchMock
        .mockResolvedValueOnce(reply('', 429, { 'retry-after': '3', 'x-ratelimit-remaining-tokens': '0', 'x-ratelimit-reset-tokens': '2.5s' }))
        .mockResolvedValueOnce(reply(validRows));
      const progress: string[] = [];
      const pending = readLogSheetWithGroq('file://sheet.jpg', { onProgress: (t) => progress.push(t) });
      await jest.advanceTimersByTimeAsync(5000);
      const result = await pending;
      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(progress).toEqual(expect.arrayContaining(['Reading with AI…', 'AI is busy — retrying in 3s…', 'AI is busy — retrying in 1s…']));
    });

    it('waits out an OTPM 429 from the message and retries once', async () => {
      fetchMock.mockResolvedValueOnce(reply('', 429, {}, { error: OTPM_429 })).mockResolvedValueOnce(reply(validRows));
      const progress: string[] = [];
      const pending = readLogSheetWithGroq('file://sheet.jpg', { onProgress: (t) => progress.push(t) });
      await jest.advanceTimersByTimeAsync(31_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(3000);
      expect((await pending).ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(progress).toContain('AI is busy — retrying in 33s…');
    });

    it('waits for the output budget between back-to-back scans', async () => {
      fetchMock.mockResolvedValue(reply(validRows));
      expect((await readLogSheetWithGroq('file://sheet.jpg')).ok).toBe(true);
      const progress: string[] = [];
      const pending = readLogSheetWithGroq('file://sheet.jpg', { onProgress: (t) => progress.push(t) });
      await jest.advanceTimersByTimeAsync(40_000);
      expect((await pending).ok).toBe(true);
      // 677 used + 950 reserved - 1000 limit = 627 tokens to drain at 1000/min, about 37.7s.
      expect(progress[0]).toBe('AI is busy — retrying in 38s…');
    });

    it('returns cancelled when aborted while waiting for capacity', async () => {
      fetchMock.mockResolvedValue(reply(validRows));
      expect((await readLogSheetWithGroq('file://sheet.jpg')).ok).toBe(true);
      const controller = new AbortController();
      const pending = readLogSheetWithGroq('file://sheet.jpg', { signal: controller.signal });
      await jest.advanceTimersByTimeAsync(2000);
      controller.abort();
      await jest.advanceTimersByTimeAsync(1000);
      expect(await pending).toEqual({ ok: false, reason: 'cancelled' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('gives up after a second 429', async () => {
      fetchMock.mockResolvedValue(reply('', 429, { 'retry-after': '2' }));
      const pending = readLogSheetWithGroq('file://sheet.jpg');
      await jest.advanceTimersByTimeAsync(5000);
      expect(await pending).toEqual({ ok: false, reason: 'rate-limited', retryAfterSec: 2 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('does not wait when the server asks for more than the cap', async () => {
      fetchMock.mockResolvedValue(reply('', 429, { 'x-ratelimit-remaining-requests': '0', 'x-ratelimit-reset-requests': '1h2m' }));
      const result = await readLogSheetWithGroq('file://sheet.jpg');
      expect(result).toEqual({ ok: false, reason: 'rate-limited', retryAfterSec: 3720 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});

describe('resolveStructuredSheet on a vision read', () => {
  it('repairs a mistyped Previous value and flags it', () => {
    const rows: StructuredCellRow[] = Array.from({ length: 10 }, (_, i) => {
      const prev = 4460 + i * 0.5;
      const amtPrev = 44525.92 + i * 2;
      return {
        date: `${String(i + 1).padStart(2, '0')}-06-25`,
        rhPresent: String(prev + 0.5),
        rhPrevious: String(prev),
        rhDiff: '0.5',
        kwhPresent: (amtPrev + 2).toFixed(2),
        kwhPrevious: amtPrev.toFixed(2),
        kwhDiff: '2',
        diesel: '0',
        maintenance: '0',
        cost: '0',
        remarks: 'Warm-up',
      };
    });
    rows[5] = { ...rows[5], rhPrevious: '4426.5' };

    const draft = resolveStructuredSheet(rows, 'Month of June-2025', new Date(2025, 6, 1));
    expect(draft?.month).toBe('2025-06');
    expect(draft?.rows).toHaveLength(10);
    expect(draft?.rows[5].rhPrevious).toBe(4462.5);
    expect(draft?.rows[5].flags.rhPrevious).toBeDefined();
    expect(draft?.rows[0].date).toBe('2025-06-01');
    expect(countFlags(draft!.rows, 'check') + countFlags(draft!.rows, 'fixed')).toBeGreaterThanOrEqual(1);
  });
});

describe('resolveStructuredSheet extras and grouped numbers', () => {
  const base = (i: number): StructuredCellRow => ({
    date: String(i + 1),
    rhPresent: String(4461 + i),
    rhPrevious: String(4460 + i),
    rhDiff: '1',
    kwhPresent: `1,${502 + i * 2}`,
    kwhPrevious: `1,${500 + i * 2}`,
    kwhDiff: '2',
    diesel: '0',
    maintenance: '0',
    cost: '1,500',
    remarks: '',
  });

  it('reads comma thousands as whole numbers', () => {
    const rows = Array.from({ length: 5 }, (_, i) => base(i));
    const draft = resolveStructuredSheet(rows, 'June 2025', new Date(2025, 6, 1));
    expect(draft?.rows[2].kwhPrevious).toBe(1504);
    expect(draft?.rows[2].kwhPresent).toBe(1506);
    expect(draft?.rows[2].kwhDiff).toBe(2);
    expect(draft?.rows[2].cost).toBe(1500);
  });

  it('keeps custom column values, parsing number columns', () => {
    const rows = Array.from({ length: 3 }, (_, i) => ({ ...base(i), extra: { c_oil: '2,500', c_note: 'ok', c_empty: null } }));
    const draft = resolveStructuredSheet(rows, 'June 2025', new Date(2025, 6, 1), [
      { id: 'c_oil', kind: 'number' },
      { id: 'c_note', kind: 'text' },
      { id: 'c_empty', kind: 'number' },
    ]);
    expect(draft?.rows[0].extra).toEqual({ c_oil: 2500, c_note: 'ok', c_empty: null });
  });

  it('keeps raw extra values when column kinds are unknown', () => {
    const rows = [{ ...base(0), extra: { c_x: '12' } }, base(1)];
    const draft = resolveStructuredSheet(rows, 'June 2025', new Date(2025, 6, 1));
    expect(draft?.rows[0].extra).toEqual({ c_x: '12' });
    expect(draft?.rows[1].extra).toBeUndefined();
  });
});
