import { RefObject, useEffect } from 'react';
import { Keyboard, TextInput } from 'react-native';

export const NOTE_MAX_LENGTH = 200;

export function shouldShowKeypad(noteFocused: boolean): boolean {
  return !noteFocused;
}

export function useBlurOnKeyboardHide(ref: RefObject<TextInput | null>) {
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => ref.current?.blur());
    return () => sub.remove();
  }, [ref]);
}
