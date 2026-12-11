import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export const REVEAL_WINDOW_MS = 600;

export function useRevealWindowOpen(windowMs: number = REVEAL_WINDOW_MS): boolean {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(!reduceMotion);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setOpen(false), windowMs);
    return () => clearTimeout(id);
  }, [open, windowMs]);

  return open && !reduceMotion;
}
