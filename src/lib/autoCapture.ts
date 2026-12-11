export interface MotionSample {
  t: number;
  /** Acceleration including gravity, m/s². */
  ax: number;
  ay: number;
  az: number;
  /** Rotation-rate magnitude, deg/s. */
  rot: number;
}

export interface MinText {
  words: number;
  digits: number;
}

export type AutoPhase = 'idle' | 'steady' | 'probing' | 'blurry' | 'countdown' | 'capture';

export interface AutoState {
  phase: AutoPhase;
  steadySince: number | null;
  lastProbeAt: number;
  countdownStart: number | null;
  cooldownUntil: number;
}

export type AutoEvent =
  | { type: 'motion'; still: boolean; now: number }
  | { type: 'probeResult'; clear: boolean; now: number }
  | { type: 'probeFailed'; now: number }
  | { type: 'captured'; now: number }
  | { type: 'reset'; now: number };

export const AUTO_CONFIG = {
  sampleIntervalMs: 80,
  stillWindowMs: 450,
  minWindowSamples: 4,
  maxAccelStd: 0.18,
  maxRotation: 14,
  steadyMs: 900,
  probeIntervalMs: 1200,
  countdownMs: 1000,
  cooldownMs: 2500,
};

export const RECEIPT_MIN_TEXT: MinText = { words: 6, digits: 0 };
export const LOG_SHEET_MIN_TEXT: MinText = { words: 12, digits: 25 };

export const initialAutoState: AutoState = {
  phase: 'idle',
  steadySince: null,
  lastProbeAt: -Infinity,
  countdownStart: null,
  cooldownUntil: -Infinity,
};

// Keeps only samples inside the trailing window.
export function pushSample(
  window: MotionSample[],
  sample: MotionSample,
  windowMs = AUTO_CONFIG.stillWindowMs,
): MotionSample[] {
  const next = window.filter((s) => sample.t - s.t <= windowMs);
  next.push(sample);
  return next;
}

function std(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
}

export function motionStats(samples: MotionSample[]): { accelStd: number; rotMean: number } {
  if (samples.length === 0) return { accelStd: Infinity, rotMean: Infinity };
  const accelStd = std(samples.map((s) => s.ax)) + std(samples.map((s) => s.ay)) + std(samples.map((s) => s.az));
  const rotMean = samples.reduce((a, s) => a + s.rot, 0) / samples.length;
  return { accelStd, rotMean };
}

export function isStill(samples: MotionSample[], cfg = AUTO_CONFIG): boolean {
  if (samples.length < cfg.minWindowSamples) return false;
  const { accelStd, rotMean } = motionStats(samples);
  return accelStd <= cfg.maxAccelStd && rotMean <= cfg.maxRotation;
}

export function countText(text: string): { words: number; digits: number } {
  return {
    words: text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length,
    digits: (text.match(/\d/g) ?? []).length,
  };
}

export function isTextClear(found: { words: number; digits: number }, min: MinText): boolean {
  return found.words >= min.words && found.digits >= min.digits;
}

export function autoReducer(state: AutoState, event: AutoEvent, cfg = AUTO_CONFIG): AutoState {
  const { now } = event;
  switch (event.type) {
    case 'reset':
      return { ...initialAutoState, lastProbeAt: state.lastProbeAt, cooldownUntil: state.cooldownUntil };
    case 'captured':
      return { ...initialAutoState, lastProbeAt: state.lastProbeAt, cooldownUntil: now + cfg.cooldownMs };
    case 'probeFailed':
      return state.phase === 'probing' ? { ...state, phase: 'steady' } : state;
    case 'probeResult':
      if (state.phase !== 'probing') return state;
      return event.clear
        ? { ...state, phase: 'countdown', countdownStart: now }
        : { ...state, phase: 'blurry' };
    case 'motion': {
      if (!event.still) {
        if (state.phase === 'idle' || state.phase === 'capture') return state;
        return { ...state, phase: 'idle', steadySince: null, countdownStart: null };
      }
      if (state.phase === 'idle') return { ...state, phase: 'steady', steadySince: now };
      if (state.phase === 'countdown') {
        return now - (state.countdownStart ?? now) >= cfg.countdownMs ? { ...state, phase: 'capture' } : state;
      }
      if (
        (state.phase === 'steady' || state.phase === 'blurry') &&
        now - (state.steadySince ?? now) >= cfg.steadyMs &&
        now - state.lastProbeAt >= cfg.probeIntervalMs &&
        now >= state.cooldownUntil
      ) {
        return { ...state, phase: 'probing', lastProbeAt: now };
      }
      return state;
    }
  }
}

export function autoStatusText(phase: AutoPhase): string {
  switch (phase) {
    case 'probing':
      return 'Checking clarity…';
    case 'blurry':
      return 'Too blurry — move closer / add light';
    case 'countdown':
    case 'capture':
      return 'Capturing…';
    default:
      return 'Hold steady…';
  }
}

// Auto toggle memory for the current app session, keyed per scanner.
const sessionPrefs = new Map<string, boolean>();

export function getAutoPref(key: string, fallback: boolean): boolean {
  return sessionPrefs.get(key) ?? fallback;
}

export function setAutoPref(key: string, value: boolean): void {
  sessionPrefs.set(key, value);
}
