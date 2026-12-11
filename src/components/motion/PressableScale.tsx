import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { animateTo, settleTo } from './nativeMotion';
import { motionDuration, PRESS_SCALE } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  style?: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
  scaleTo?: number;
  dimTo?: number;
  underlayColor?: string;
  children?: ReactNode;
}

export function PressableScale({
  style,
  scaleTo = PRESS_SCALE,
  dimTo = 1,
  underlayColor,
  children,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const reduceMotion = useReducedMotion();
  const [pressed] = useState(() => new Animated.Value(0));
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const scale = reduceMotion ? 1 : scaleTo;
  const transform = [
    { scale: pressed.interpolate({ inputRange: [0, 1], outputRange: [1, scale] }) },
  ];
  const animated =
    dimTo === 1
      ? { transform }
      : { transform, opacity: pressed.interpolate({ inputRange: [0, 1], outputRange: [1, dimTo] }) };
  const drive = (toValue: number, duration: number) => {
    stop.current?.();
    if (reduceMotion) {
      stop.current = null;
      settleTo(pressed, toValue);
      return;
    }
    stop.current = animateTo(pressed, toValue, { duration });
  };
  return (
    <AnimatedPressable
      {...rest}
      style={[style, scale === 1 && dimTo === 1 ? null : animated]}
      onPressIn={(e) => {
        drive(1, motionDuration.press);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        drive(0, motionDuration.fast);
        onPressOut?.(e);
      }}
    >
      {!!underlayColor && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: underlayColor }, { opacity: pressed }]}
        />
      )}
      {children}
    </AnimatedPressable>
  );
}
