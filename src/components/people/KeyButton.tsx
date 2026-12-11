import { ReactNode } from 'react';
import { PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { PressableScale } from '../motion/PressableScale';
import { radius } from '../../theme';

interface KeyButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  face: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function KeyButton({ face, style, children, disabled, ...rest }: KeyButtonProps) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      style={[styles.face, face, style]}
    >
      {children}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
});
