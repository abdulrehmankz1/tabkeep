jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (c: unknown) => c },
  useAnimatedStyle: () => ({}),
  useReducedMotion: () => false,
  withTiming: (v: number) => v,
  Easing: { bezier: () => (t: number) => t },
  FadeInUp: {},
  LinearTransition: { duration: () => ({ easing: () => ({}) }) },
}));
/* eslint-disable import/first */
import {
  MAX_STAGGER_ITEMS,
  motionDuration,
  motionTiming,
  resolveDuration,
  stackAnimation,
  staggerDelay,
  STAGGER_STEP,
} from '../components/motion/tokens';
import { ICON_SIZES, resolveIconSize } from '../components/icons';
import { amountPrefix } from '../components/ui/ListRow';

describe('motion tokens', () => {
  it('caps stagger at the sixth item', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(2)).toBe(2 * STAGGER_STEP);
    expect(staggerDelay(50)).toBe((MAX_STAGGER_ITEMS - 1) * STAGGER_STEP);
    expect(staggerDelay(-3)).toBe(0);
  });
  it('keeps durations within 120-250ms', () => {
    for (const d of Object.values(motionDuration)) {
      expect(d).toBeGreaterThanOrEqual(120);
      expect(d).toBeLessThanOrEqual(250);
    }
  });
  it('zeroes duration with reduce motion', () => {
    expect(resolveDuration(200, true)).toBe(0);
    expect(resolveDuration(200, false)).toBe(200);
  });
  it('turns timings and stack transitions off with reduce motion', () => {
    expect(motionTiming(200, true).duration).toBe(0);
    expect(motionTiming(200, false).duration).toBe(200);
    expect(stackAnimation('slide_from_right', true)).toBe('none');
    expect(stackAnimation('slide_from_right', false)).toBe('slide_from_right');
  });
});

describe('icon sizes', () => {
  it('maps names to 16/20/24', () => {
    expect(ICON_SIZES).toEqual({ sm: 16, md: 20, lg: 24 });
    expect(resolveIconSize('md')).toBe(20);
    expect(resolveIconSize(18)).toBe(18);
  });
});

describe('amountPrefix', () => {
  it('adds sign by tone and never doubles it', () => {
    expect(amountPrefix('in', 'Rs 10')).toBe('+');
    expect(amountPrefix('out', 'Rs 10')).toBe('-');
    expect(amountPrefix('out', '-Rs 10')).toBe('');
    expect(amountPrefix('neutral', 'Rs 10')).toBe('');
  });
});
