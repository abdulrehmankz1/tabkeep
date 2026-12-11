import { Easing } from 'react-native-reanimated';

export const motionDuration = {
  press: 120,
  fast: 150,
  base: 200,
  slow: 250,
} as const;

export const motionBezier = [0.2, 0.8, 0.2, 1] as const;

export const motionEasing = Easing.bezier(
  motionBezier[0],
  motionBezier[1],
  motionBezier[2],
  motionBezier[3],
);

export const sheetMotion = { duration: 220, easing: motionEasing } as const;
export const toastMotion = { duration: 180, easing: motionEasing } as const;

export const selectionSpring = { damping: 32, stiffness: 320, mass: 1 } as const;
export const fabSpring = { damping: 28, stiffness: 300, mass: 0.9 } as const;

export const REVEAL_DURATION = 400;
export const TAB_FADE_DURATION = 150;
export const SHAKE_DISTANCE = 6;
export const SHAKE_STEP = 50;

export const PRESS_SCALE = 0.97;
export const PRESS_SCALE_ICON = 0.92;
export const PRESS_SCALE_ROW = 0.985;
export const PRESS_DIM = 0.85;
export const MAX_STAGGER_ITEMS = 6;
export const STAGGER_STEP = 35;

export function staggerDelay(index: number, step: number = STAGGER_STEP): number {
  const i = Math.max(0, Math.min(Math.floor(index), MAX_STAGGER_ITEMS - 1));
  return i * step;
}

export function resolveDuration(duration: number, reduceMotion: boolean): number {
  return reduceMotion ? 0 : duration;
}

export function motionTiming(duration: number, reduceMotion: boolean) {
  return { duration: resolveDuration(duration, reduceMotion), easing: motionEasing };
}

export function stackAnimation<T extends string>(animation: T, reduceMotion: boolean): T | 'none' {
  return reduceMotion ? 'none' : animation;
}
