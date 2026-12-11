import { useEffect, useState } from 'react';
import { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { fadeInUp, listLayout } from './entering';
import { MAX_STAGGER_ITEMS, motionDuration, motionEasing } from './tokens';

const ENTRANCE_WINDOW_MS = 600;

export function useEntranceWindow(ready = true, ms = ENTRANCE_WINDOW_MS): boolean {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!ready || !open) return;
    const id = setTimeout(() => setOpen(false), ms);
    return () => clearTimeout(id);
  }, [ready, open, ms]);
  return open;
}

export type RowArrival = 'fade' | 'rise';

export function rowEntering(
  index: number,
  entrance: boolean,
  reduceMotion: boolean,
  arrival: RowArrival = 'fade',
) {
  if (reduceMotion) return undefined;
  if (entrance) return index < MAX_STAGGER_ITEMS ? fadeInUp(index) : undefined;
  if (arrival === 'rise') return fadeInUp(0);
  return FadeIn.duration(motionDuration.fast).easing(motionEasing);
}

export function rowExiting(reduceMotion: boolean) {
  return reduceMotion ? undefined : FadeOut.duration(motionDuration.fast).easing(motionEasing);
}

export function rowLayout(reduceMotion: boolean) {
  return reduceMotion ? undefined : listLayout;
}

export function useEntranceCountUp(value: number, enabled = true, duration = 400): number {
  const reduceMotion = useReducedMotion();
  const [animate] = useState(enabled && !reduceMotion);
  const [factor, setFactor] = useState(animate ? 0 : 1);

  useEffect(() => {
    if (!animate) return;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      setFactor(1 - Math.pow(1 - p, 3));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, duration]);

  return factor >= 1 ? value : Math.round(value * factor);
}
