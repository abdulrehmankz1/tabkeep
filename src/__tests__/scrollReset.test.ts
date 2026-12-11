import { createBlurScrollReset, scrollNodeToTop } from '../lib/scrollReset';

function fakeTimers() {
  const queue = new Map<number, () => void>();
  let id = 0;
  return {
    timers: {
      set: (fn: () => void) => {
        id += 1;
        queue.set(id, fn);
        return id;
      },
      clear: (h: unknown) => {
        queue.delete(h as number);
      },
    },
    runAll: () => {
      const fns = [...queue.values()];
      queue.clear();
      fns.forEach((f) => f());
    },
    size: () => queue.size,
  };
}

describe('scrollNodeToTop', () => {
  it('uses scrollToOffset for lists without animation', () => {
    const scrollToOffset = jest.fn();
    expect(scrollNodeToTop({ scrollToOffset })).toBe(true);
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
  });

  it('uses scrollTo for scroll views', () => {
    const scrollTo = jest.fn();
    expect(scrollNodeToTop({ scrollTo })).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ x: 0, y: 0, animated: false });
  });

  it('falls back to the scroll responder', () => {
    const scrollTo = jest.fn();
    expect(scrollNodeToTop({ getScrollResponder: () => ({ scrollTo }) })).toBe(true);
    expect(scrollTo).toHaveBeenCalled();
  });

  it('ignores missing nodes', () => {
    expect(scrollNodeToTop(null)).toBe(false);
    expect(scrollNodeToTop({})).toBe(false);
  });
});

describe('createBlurScrollReset', () => {
  it('resets after the blur delay', () => {
    const t = fakeTimers();
    const reset = jest.fn();
    const ctl = createBlurScrollReset(reset, 400, t.timers);
    ctl.onBlur();
    expect(reset).not.toHaveBeenCalled();
    t.runAll();
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('resets immediately when refocused before the delay', () => {
    const t = fakeTimers();
    const reset = jest.fn();
    const ctl = createBlurScrollReset(reset, 400, t.timers);
    ctl.onBlur();
    ctl.onFocus();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(t.size()).toBe(0);
  });

  it('does nothing on focus without a prior blur', () => {
    const t = fakeTimers();
    const reset = jest.fn();
    createBlurScrollReset(reset, 400, t.timers).onFocus();
    expect(reset).not.toHaveBeenCalled();
  });

  it('cancels pending reset on dispose', () => {
    const t = fakeTimers();
    const reset = jest.fn();
    const ctl = createBlurScrollReset(reset, 400, t.timers);
    ctl.onBlur();
    ctl.dispose();
    t.runAll();
    expect(reset).not.toHaveBeenCalled();
  });
});
