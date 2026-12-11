import { useNavigation, useScrollToTop } from 'expo-router';
import { type RefObject, useEffect } from 'react';
import { createBlurScrollReset, scrollNodeToTop } from './scrollReset';

type NavState = { index?: number; routes?: { key: string }[] } | undefined;

function focusedKey(state: NavState): string | undefined {
  return state?.routes?.[state.index ?? 0]?.key;
}

export function useScrollToTopOnBlur<T>(ref: RefObject<T | null>) {
  const navigation = useNavigation();
  useScrollToTop(ref as Parameters<typeof useScrollToTop>[0]);

  useEffect(() => {
    const ctl = createBlurScrollReset(() => {
      scrollNodeToTop(ref.current);
    });
    let ownKey = focusedKey(navigation.getState() as NavState);
    const offBlur = navigation.addListener('blur', () => {
      const key = focusedKey(navigation.getState() as NavState);
      if (key !== undefined && key === ownKey) return;
      ctl.onBlur();
    });
    const offFocus = navigation.addListener('focus', () => {
      ownKey = focusedKey(navigation.getState() as NavState);
      ctl.onFocus();
    });
    return () => {
      offBlur();
      offFocus();
      ctl.dispose();
    };
  }, [navigation, ref]);
}
