import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export function useRevealCount(value: number, duration = 400, enabled = true): number {
  const reduceMotion = useReducedMotion() || !enabled;
  const [shown, setShown] = useState(reduceMotion ? value : 0);
  const fromRef = useRef(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) {
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    if (from === value) return;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const next = Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3)));
      fromRef.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const guard = setTimeout(() => {
      cancelAnimationFrame(frame);
      fromRef.current = value;
      setShown(value);
    }, duration + 400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(guard);
    };
  }, [value, duration, reduceMotion]);

  return reduceMotion ? value : shown;
}

const WHOLE_PERCENT = /^(\d+)%$/;

export function useRevealPercent(text: string, duration = 250, enabled = true): string {
  const match = WHOLE_PERCENT.exec(text);
  const shown = useRevealCount(match ? Number(match[1]) : 0, duration, enabled);
  return match ? `${shown}%` : text;
}
