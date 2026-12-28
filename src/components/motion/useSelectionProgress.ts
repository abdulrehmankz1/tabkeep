import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { settleTo, useAnimatedTarget } from './nativeMotion';
import { motionDuration } from './tokens';

const INK_SETTLE_SLACK = 60;

export function useSelectionProgress(
  selected: boolean,
  duration: number = motionDuration.fast,
  native: boolean = false,
) {
  const reduceMotion = useReducedMotion();
  return useAnimatedTarget(selected ? 1 : 0, duration, reduceMotion, native);
}

export function useSelectionInk(
  selected: boolean,
  off: string,
  on: string,
  duration: number = motionDuration.fast,
): string | Animated.AnimatedInterpolation<string> {
  const reduceMotion = useReducedMotion();
  const progress = useSelectionProgress(selected, duration);
  const [last, setLast] = useState(selected);
  const [moving, setMoving] = useState(false);
  if (last !== selected) {
    setLast(selected);
    setMoving(!reduceMotion);
  }
  const targetRef = useRef(selected ? 1 : 0);
  useEffect(() => {
    targetRef.current = selected ? 1 : 0;
  }, [selected]);
  const palette = `${off}|${on}`;
  const [lastPalette, setLastPalette] = useState(palette);
  if (lastPalette !== palette) {
    setLastPalette(palette);
    setMoving(false);
  }
  useEffect(() => {
    progress.stopAnimation();
    settleTo(progress, targetRef.current);
  }, [palette, progress]);
  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => {
      settleTo(progress, selected ? 1 : 0);
      setMoving(false);
    }, duration + INK_SETTLE_SLACK);
    return () => clearTimeout(timer);
  }, [moving, selected, duration, progress]);
  if (!moving || reduceMotion) return selected ? on : off;
  return progress.interpolate({ inputRange: [0, 1], outputRange: [off, on] });
}
