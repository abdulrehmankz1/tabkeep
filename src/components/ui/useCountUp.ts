import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export function useCountUp(value: number, enabled: boolean, duration = 400): number {
  const reduceMotion = useReducedMotion();
  const active = enabled && !reduceMotion;
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    if (!active) {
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
    return () => cancelAnimationFrame(frame);
  }, [value, duration, active]);

  return active ? shown : value;
}
