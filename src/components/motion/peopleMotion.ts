import { useEffect, useState } from 'react';
import { FadeIn, FadeOut } from 'react-native-reanimated';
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
