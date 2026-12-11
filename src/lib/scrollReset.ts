type Scrollable = {
  scrollTo?: (opts: { x?: number; y?: number; animated?: boolean }) => void;
  scrollToOffset?: (opts: { offset: number; animated?: boolean }) => void;
  getScrollResponder?: () => unknown;
};

export const BLUR_RESET_DELAY_MS = 400;

export function scrollNodeToTop(node: unknown): boolean {
  if (node == null || typeof node !== 'object') return false;
  const n = node as Scrollable;
  if (typeof n.scrollToOffset === 'function') {
    n.scrollToOffset({ offset: 0, animated: false });
    return true;
  }
  if (typeof n.scrollTo === 'function') {
    n.scrollTo({ x: 0, y: 0, animated: false });
    return true;
  }
  if (typeof n.getScrollResponder === 'function') {
    return scrollNodeToTop(n.getScrollResponder());
  }
  return false;
}

type Timers = {
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
};

const defaultTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export function createBlurScrollReset(
  reset: () => void,
  delay = BLUR_RESET_DELAY_MS,
  timers: Timers = defaultTimers,
) {
  let pending: unknown = null;
  const flush = () => {
    if (pending == null) return;
    timers.clear(pending);
    pending = null;
    reset();
  };
  return {
    onBlur() {
      if (pending != null) timers.clear(pending);
      pending = timers.set(() => {
        pending = null;
        reset();
      }, delay);
    },
    onFocus: flush,
    dispose() {
      if (pending != null) timers.clear(pending);
      pending = null;
    },
  };
}
