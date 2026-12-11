import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { motionDuration } from './tokens';

export function useFirstReveal(ready = true): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!ready || done) return;
    const frame = requestAnimationFrame(() => setDone(true));
    return () => cancelAnimationFrame(frame);
  }, [ready, done]);
  return ready && !done;
}

export type SwapDirection = -1 | 0 | 1;

const SWAP_SHIFT = 25;

export function useMonthSwap(offset: number) {
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState<{ offset: number; direction: SwapDirection }>({
    offset,
    direction: 0,
  });
  let direction = state.direction;
  if (state.offset !== offset) {
    direction = offset < state.offset ? 1 : -1;
    setState({ offset, direction });
  }
  return {
    enabled: !reduceMotion && direction !== 0,
    duration: motionDuration.base,
    translateX: direction * SWAP_SHIFT,
  };
}
