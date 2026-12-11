import { useReducedMotion } from 'react-native-reanimated';
import { useAnimatedTarget } from './nativeMotion';
import { motionDuration } from './tokens';

export function useSelectionProgress(
  selected: boolean,
  duration: number = motionDuration.fast,
  native: boolean = false,
) {
  const reduceMotion = useReducedMotion();
  return useAnimatedTarget(selected ? 1 : 0, duration, reduceMotion, native);
}
