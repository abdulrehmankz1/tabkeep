import {
  getDailyRemaining,
  getGroqOutputLimit,
  groqWaitMs,
  noteGroqLimitError,
  noteGroqRateLimited,
  parseGroqLimitMessage,
  parseResetDuration,
  recordGroqResponse,
  reserveGroqOutput,
  resetGroqRateLimiter,
  retryAfterFromHeaders,
  settleGroqOutput,
  waitForGroqCapacity,
} from '../lib/groqRateLimiter';

const headerBag = (h: Record<string, string>) => ({ get: (name: string) => h[name.toLowerCase()] ?? null });

describe('parseResetDuration', () => {
  it.each([
    ['17.07s', 17.07],
    ['1m26.4s', 86.4],
    ['142ms', 0.142],
    ['2h0m3s', 7203],
    ['12', 12],
    ['0s', 0],
  ])('%s -> %s', (input, expected) => {
    expect(parseResetDuration(input)).toBeCloseTo(expected, 5);
  });

  it.each([null, undefined, '', 'soon', '5x', '1m bad'])('rejects %p', (input) => {
    expect(parseResetDuration(input as string | null)).toBeNull();
  });
});

describe('limiter state', () => {
  const NOW = 1_000_000;
  beforeEach(() => resetGroqRateLimiter());

  it('lets a request through with no history', () => {
    expect(groqWaitMs(4400, NOW)).toBe(0);
  });

  it('refills local spend linearly over the 60s window', () => {
    recordGroqResponse(null, 3765, NOW);
    expect(groqWaitMs(4000, NOW)).toBe(0);
    // 165 tokens short; 3765 tokens refill over 60s, so ~2.7s.
    expect(groqWaitMs(4400, NOW)).toBe(2700);
    recordGroqResponse(null, 4000, NOW + 1000);
    expect(groqWaitMs(4400, NOW + 1000)).toBeGreaterThan(30_000);
    expect(groqWaitMs(4400, NOW + 61_000)).toBe(0);
  });

  it('respects header remaining tokens until their reset', () => {
    recordGroqResponse(
      headerBag({ 'x-ratelimit-limit-tokens': '8000', 'x-ratelimit-remaining-tokens': '1200', 'x-ratelimit-reset-tokens': '17.07s' }),
      0,
      NOW,
    );
    // Linear refill from 1200 to 8000 over 17.07s reaches 4400 after ~8.03s.
    expect(groqWaitMs(4400, NOW)).toBe(8100);
    expect(groqWaitMs(1000, NOW)).toBe(0);
    expect(groqWaitMs(8000, NOW + 17_070)).toBe(0);
  });

  it('honours a 429 back-off and exposes the daily remainder', () => {
    noteGroqRateLimited(5, NOW);
    expect(groqWaitMs(100, NOW)).toBe(5000);
    expect(getDailyRemaining(NOW)).toBeNull();
    recordGroqResponse(headerBag({ 'x-ratelimit-remaining-requests': '998', 'x-ratelimit-reset-requests': '1m26.4s' }), 0, NOW);
    expect(getDailyRemaining(NOW)).toBe(998);
  });

  it('reads retry-after before reset headers', () => {
    expect(retryAfterFromHeaders(headerBag({ 'retry-after': '7', 'x-ratelimit-reset-tokens': '17s' }))).toBe(7);
    expect(retryAfterFromHeaders(headerBag({ 'x-ratelimit-reset-tokens': '17.07s' }))).toBe(17.07);
    expect(
      retryAfterFromHeaders(headerBag({ 'x-ratelimit-remaining-requests': '0', 'x-ratelimit-reset-requests': '2m', 'x-ratelimit-reset-tokens': '1s' })),
    ).toBe(120);
  });
});

describe('output tokens per minute', () => {
  const NOW = 1_000_000;
  beforeEach(() => resetGroqRateLimiter());

  it('parses OTPM 429 and too-large messages', () => {
    expect(
      parseGroqLimitMessage('Rate limit reached for model `qwen/qwen3.8-27b` on output tokens per minute (OTPM): Limit 1000, Used 591, Requested 950. Please try again in 32.46s.'),
    ).toEqual({ scope: 'OTPM', limit: 1000, used: 591, requested: 950, retryAfterSec: 32.46, tooLarge: false });
    expect(parseGroqLimitMessage('Request too large for model `x` on output tokens per minute (OTPM): Limit 1000, Requested 3724')).toEqual({
      scope: 'OTPM',
      limit: 1000,
      used: null,
      requested: 3724,
      retryAfterSec: null,
      tooLarge: true,
    });
    expect(parseGroqLimitMessage('Rate limit reached (TPM): Limit 6,000, Used 5,900, Requested 1,200. Please try again in 1m2.5s.')).toMatchObject({
      limit: 6000,
      used: 5900,
      retryAfterSec: 62.5,
    });
    expect(parseGroqLimitMessage(null)).toMatchObject({ scope: null, limit: null, retryAfterSec: null, tooLarge: false });
  });

  it('reserves max_tokens and drains at limit per minute', () => {
    expect(groqWaitMs(3000, NOW, 950)).toBe(0);
    reserveGroqOutput(950, NOW);
    expect(groqWaitMs(3000, NOW, 950)).toBe(54_000);
    settleGroqOutput(950, 677, NOW);
    expect(groqWaitMs(3000, NOW, 950)).toBe(37_700);
    expect(groqWaitMs(3000, NOW + 40_000, 950)).toBe(0);
  });

  it('learns the limit and usage from a 429', () => {
    noteGroqLimitError(parseGroqLimitMessage('(OTPM): Limit 2000, Used 1500, Requested 950. Please try again in 13.5s.'), NOW);
    expect(getGroqOutputLimit()).toBe(2000);
    expect(groqWaitMs(100, NOW, 950)).toBe(13_500);
  });
});

describe('waitForGroqCapacity', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetGroqRateLimiter();
  });
  afterEach(() => jest.useRealTimers());

  it('counts down each second until capacity frees up', async () => {
    noteGroqRateLimited(3);
    const ticks: number[] = [];
    let done = false;
    const pending = waitForGroqCapacity(4000, (s) => ticks.push(s)).then((v) => {
      done = v;
    });
    await jest.advanceTimersByTimeAsync(2000);
    expect(done).toBe(false);
    await jest.advanceTimersByTimeAsync(1000);
    await pending;
    expect(done).toBe(true);
    expect(ticks).toEqual([3, 2, 1]);
  });

  it('returns false immediately when the wait exceeds the cap', async () => {
    noteGroqRateLimited(300);
    const onWait = jest.fn();
    await expect(waitForGroqCapacity(4000, onWait)).resolves.toBe(false);
    expect(onWait).not.toHaveBeenCalled();
  });

  it('rejects when aborted', async () => {
    noteGroqRateLimited(10);
    const controller = new AbortController();
    const pending = waitForGroqCapacity(4000, undefined, controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('aborted');
  });
});
