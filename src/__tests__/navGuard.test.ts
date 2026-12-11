import { router } from 'expo-router';

let safeBack: () => boolean;
let safePush: (href: string) => boolean;
let safeReplace: (href: string) => boolean;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));

describe('navGuard', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    jest.clearAllMocks();
    jest.isolateModules(() => {
      const guard = require('../lib/navGuard');
      safeBack = guard.safeBack;
      safePush = guard.safePush;
      safeReplace = guard.safeReplace;
    });
  });
  afterEach(() => jest.useRealTimers());

  it('reports whether navigation happened', () => {
    expect(safePush('/history')).toBe(true);
    expect(safeReplace('/history')).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
    jest.advanceTimersByTime(600);
    expect(safeReplace('/history')).toBe(true);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it('ignores a second push to the same target even after the short lock', () => {
    jest.advanceTimersByTime(2000);
    expect(safePush('/add-transaction?personId=1&direction=gave')).toBe(true);
    jest.advanceTimersByTime(900);
    expect(safePush('/add-transaction?personId=1&direction=gave')).toBe(false);
    expect(router.push).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1000);
    expect(safePush('/add-transaction?personId=1&direction=gave')).toBe(true);
  });

  it('allows different targets once the short lock expires', () => {
    jest.advanceTimersByTime(2000);
    expect(safePush('/a')).toBe(true);
    jest.advanceTimersByTime(700);
    expect(safePush('/b')).toBe(true);
  });

  it('does not pop two screens on a double back tap', () => {
    jest.advanceTimersByTime(2000);
    expect(safeBack()).toBe(true);
    expect(safeBack()).toBe(false);
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
