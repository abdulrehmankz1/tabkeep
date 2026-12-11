import {
  AUTO_CONFIG,
  AutoEvent,
  autoReducer,
  AutoState,
  autoStatusText,
  countText,
  getAutoPref,
  initialAutoState,
  isStill,
  isTextClear,
  LOG_SHEET_MIN_TEXT,
  MotionSample,
  motionStats,
  pushSample,
  RECEIPT_MIN_TEXT,
  setAutoPref,
} from '../lib/autoCapture';

const sample = (t: number, jitter = 0, rot = 0): MotionSample => ({
  t,
  ax: 0.1 + jitter * Math.sin(t),
  ay: 9.8 + jitter * Math.cos(t),
  az: 0.2 - jitter * Math.sin(t / 3),
  rot,
});

function run(events: AutoEvent[], start: AutoState = initialAutoState): AutoState {
  return events.reduce((s, e) => autoReducer(s, e), start);
}

const still = (now: number): AutoEvent => ({ type: 'motion', still: true, now });
const moving = (now: number): AutoEvent => ({ type: 'motion', still: false, now });

describe('stability math', () => {
  it('trims samples outside the window', () => {
    let w: MotionSample[] = [];
    for (let t = 0; t <= 1000; t += 100) w = pushSample(w, sample(t), 450);
    expect(w[0].t).toBe(600);
    expect(w[w.length - 1].t).toBe(1000);
  });

  it('reports zero variance for a phone lying flat', () => {
    const w = [0, 80, 160, 240].map((t) => sample(t));
    expect(motionStats(w).accelStd).toBeCloseTo(0);
    expect(isStill(w)).toBe(true);
  });

  it('flags shaking and rotation as not still', () => {
    const shaky = [0, 80, 160, 240, 320].map((t) => sample(t, 1.5));
    expect(isStill(shaky)).toBe(false);
    const turning = [0, 80, 160, 240].map((t) => sample(t, 0, 40));
    expect(isStill(turning)).toBe(false);
  });

  it('needs enough samples before calling it still', () => {
    expect(isStill([sample(0), sample(80)])).toBe(false);
    expect(isStill([])).toBe(false);
  });
});

describe('text clarity', () => {
  it('counts words and digits', () => {
    expect(countText('Total  12.50\nTax 1.25 — ok')).toEqual({ words: 5, digits: 7 });
  });

  it('applies receipt and log sheet thresholds', () => {
    expect(isTextClear({ words: 6, digits: 0 }, RECEIPT_MIN_TEXT)).toBe(true);
    expect(isTextClear({ words: 5, digits: 40 }, RECEIPT_MIN_TEXT)).toBe(false);
    expect(isTextClear({ words: 20, digits: 24 }, LOG_SHEET_MIN_TEXT)).toBe(false);
    expect(isTextClear({ words: 12, digits: 25 }, LOG_SHEET_MIN_TEXT)).toBe(true);
  });
});

describe('autoReducer', () => {
  it('goes idle → steady → probing after the steady time', () => {
    const s1 = run([still(0)]);
    expect(s1.phase).toBe('steady');
    expect(run([still(500)], s1).phase).toBe('steady');
    const s2 = run([still(AUTO_CONFIG.steadyMs)], s1);
    expect(s2.phase).toBe('probing');
    expect(s2.lastProbeAt).toBe(AUTO_CONFIG.steadyMs);
  });

  it('counts down after a clear probe and captures after the countdown', () => {
    const probing = run([still(0), still(900)]);
    const counting = autoReducer(probing, { type: 'probeResult', clear: true, now: 1200 });
    expect(counting.phase).toBe('countdown');
    expect(run([still(1800)], counting).phase).toBe('countdown');
    expect(run([still(2200)], counting).phase).toBe('capture');
  });

  it('cancels the countdown on movement', () => {
    const counting = run([still(0), still(900), { type: 'probeResult', clear: true, now: 1000 }]);
    const moved = autoReducer(counting, moving(1300));
    expect(moved.phase).toBe('idle');
    expect(moved.countdownStart).toBeNull();
  });

  it('shows blurry and rate-limits the next probe', () => {
    const blurry = run([still(0), still(900), { type: 'probeResult', clear: false, now: 1300 }]);
    expect(blurry.phase).toBe('blurry');
    expect(run([still(2000)], blurry).phase).toBe('blurry');
    expect(run([still(2100)], blurry).phase).toBe('probing');
  });

  it('ignores probe results after the user moved', () => {
    const moved = run([still(0), still(900), moving(1000)]);
    expect(autoReducer(moved, { type: 'probeResult', clear: true, now: 1100 }).phase).toBe('idle');
  });

  it('returns to steady when a probe fails', () => {
    const s = run([still(0), still(900), { type: 'probeFailed', now: 1000 }]);
    expect(s.phase).toBe('steady');
  });

  it('waits out the cooldown after a capture', () => {
    const captured = autoReducer(initialAutoState, { type: 'captured', now: 10_000 });
    const s = run([still(10_100), still(11_100)], captured);
    expect(s.phase).toBe('steady');
    expect(run([still(10_000 + AUTO_CONFIG.cooldownMs)], s).phase).toBe('probing');
  });

  it('reset keeps rate limits but drops progress', () => {
    const probing = run([still(0), still(900)]);
    const reset = autoReducer(probing, { type: 'reset', now: 950 });
    expect(reset.phase).toBe('idle');
    expect(reset.lastProbeAt).toBe(900);
  });

  it('maps phases to status text', () => {
    expect(autoStatusText('idle')).toBe('Hold steady…');
    expect(autoStatusText('probing')).toBe('Checking clarity…');
    expect(autoStatusText('blurry')).toMatch(/Too blurry/);
    expect(autoStatusText('countdown')).toBe('Capturing…');
  });
});

describe('session preference', () => {
  it('falls back to the default until toggled', () => {
    expect(getAutoPref('test-scan', true)).toBe(true);
    setAutoPref('test-scan', false);
    expect(getAutoPref('test-scan', true)).toBe(false);
  });
});
