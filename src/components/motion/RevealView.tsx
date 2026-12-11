import { ReactNode } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { MAX_STAGGER_ITEMS } from './tokens';
import { useRevealIn } from './useRevealIn';

interface Props {
  index?: number;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function RevealView({ index = 0, enabled = true, style, children }: Props) {
  const reduceMotion = useReducedMotion();
  const animate = enabled && !reduceMotion && index < MAX_STAGGER_ITEMS;
  const motion = useRevealIn(index, animate);
  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}
