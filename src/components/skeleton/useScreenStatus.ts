import { useCallback, useEffect, useRef, useState } from 'react';

export const MIN_SKELETON_MS = 500;

export type ScreenStatus = 'loading' | 'success' | 'error';

export function useScreenStatus(ready: boolean = true) {
  const startedAt = useRef<number | null>(null);
  const [minElapsed, setMinElapsed] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (minElapsed) return;
    if (startedAt.current === null) startedAt.current = Date.now();
    const remaining = Math.min(
      MIN_SKELETON_MS,
      Math.max(0, MIN_SKELETON_MS - (Date.now() - startedAt.current)),
    );
    const timer = setTimeout(() => setMinElapsed(true), remaining);
    return () => clearTimeout(timer);
  }, [minElapsed]);

  const done = shown || (ready && minElapsed);
  if (done && !shown) setShown(true);

  const retry = useCallback(() => {
    startedAt.current = Date.now();
    setShown(false);
    setMinElapsed(false);
  }, []);

  const status: ScreenStatus = done ? 'success' : 'loading';
  return { status: status as ScreenStatus, retry };
}
