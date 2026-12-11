import { ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { motionDuration, motionEasing, PRESS_SCALE } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const POP_SCALE = 1.04;
const POP_UP_MS = 90;

type PopKey = string | number | boolean | null | undefined;
type StyleInput = StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleInput;
  scaleTo?: number;
  popKey?: PopKey;
  popScale?: number;
  children?: ReactNode;
}

export function PopPressable({
  style,
  scaleTo = PRESS_SCALE,
  popKey,
  popScale = POP_SCALE,
  children,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const reduceMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);
  const lastPop = useRef<PopKey>(popKey);

  useEffect(() => {
    if (lastPop.current === popKey) return;
    lastPop.current = popKey;
    if (reduceMotion || popKey === false || popKey === null || popKey === undefined) return;
    scale.set(
      withSequence(
        withTiming(popScale, { duration: POP_UP_MS, easing: motionEasing }),
        withTiming(1, { duration: motionDuration.fast, easing: motionEasing }),
      ),
    );
  }, [popKey, popScale, reduceMotion, scale]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const resolved = typeof style === 'function' ? style({ pressed }) : style;

  return (
    <AnimatedPressable
      {...rest}
      style={[resolved, animated]}
      onPressIn={(e) => {
        setPressed(true);
        if (!reduceMotion) scale.set(withTiming(scaleTo, { duration: motionDuration.press, easing: motionEasing }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        if (!reduceMotion) scale.set(withTiming(1, { duration: motionDuration.fast, easing: motionEasing }));
        onPressOut?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
