import { FadeIn, FadeInUp, FadeOut, LinearTransition } from 'react-native-reanimated';
import { motionDuration, motionEasing, staggerDelay } from './tokens';

export function fadeInUp(index = 0, reduceMotion = false) {
  if (reduceMotion) return undefined;
  return FadeInUp.delay(staggerDelay(index)).duration(motionDuration.slow).easing(motionEasing);
}

export function fadeIn(reduceMotion = false, duration: number = motionDuration.fast) {
  if (reduceMotion) return undefined;
  return FadeIn.duration(duration).easing(motionEasing);
}

export function fadeOut(reduceMotion = false, duration: number = motionDuration.press) {
  if (reduceMotion) return undefined;
  return FadeOut.duration(duration).easing(motionEasing);
}

export const listLayout = LinearTransition.duration(motionDuration.base).easing(motionEasing);
