import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

let cached = false;
const listeners = new Set<() => void>();

function publish(value: boolean) {
  if (value === cached) return;
  cached = value;
  listeners.forEach((fn) => fn());
}

AccessibilityInfo.isReduceMotionEnabled?.()
  ?.then(publish)
  .catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', publish);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isSystemReduceMotion(): boolean {
  return cached;
}

export function useSystemReduceMotion(): boolean {
  return useSyncExternalStore(subscribe, isSystemReduceMotion, isSystemReduceMotion);
}
