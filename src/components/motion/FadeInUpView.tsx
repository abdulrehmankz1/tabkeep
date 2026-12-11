import { ReactNode } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useRevealIn } from './useRevealIn';

interface Props {
  index?: number;
  style?: StyleProp<ViewStyle>;
  animateLayout?: boolean;
  children?: ReactNode;
}

export function FadeInUpView({ index = 0, style, children }: Props) {
  const reduceMotion = useReducedMotion();
  const motion = useRevealIn(index, !reduceMotion);
  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}
