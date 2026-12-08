import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { radius } from '../../theme';

const AnimatedView = Animated.createAnimatedComponent(View);

interface KeyButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  face: StyleProp<ViewStyle>;
  edgeColor: string;
  travel?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function KeyButton({ face, edgeColor, travel = 3, style, children, disabled, onPressIn, onPressOut, ...rest }: KeyButtonProps) {
  const pressed = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pressed.value * travel }, { scale: 1 - pressed.value * 0.01 }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      onPressIn={(e) => {
        pressed.set(withSpring(1, { damping: 20, stiffness: 600 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.set(withSpring(0, { damping: 12, stiffness: 320 }));
        onPressOut?.(e);
      }}
      style={[styles.wrap, { paddingBottom: travel }, style]}
    >
      <View style={[styles.edge, { top: travel, backgroundColor: disabled ? 'transparent' : edgeColor }]} />
      <AnimatedView style={[styles.face, face, faceStyle]}>{children}</AnimatedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  edge: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.button,
  },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
  },
});
