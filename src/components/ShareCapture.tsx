import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

const LAYOUT_TIMEOUT_MS = 1500;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function useShareCapture() {
  const cardRef = useRef<View>(null);
  const [mounted, setMounted] = useState(false);
  const layoutWaiter = useRef<(() => void) | null>(null);
  const alive = useRef(true);

  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const onLayout = useCallback(() => {
    layoutWaiter.current?.();
    layoutWaiter.current = null;
  }, []);

  const capture = useCallback(async (): Promise<string> => {
    const laidOut = new Promise<void>((resolve) => {
      layoutWaiter.current = resolve;
    });
    setMounted(true);
    try {
      await Promise.race([laidOut, new Promise<void>((resolve) => setTimeout(resolve, LAYOUT_TIMEOUT_MS))]);
      await nextFrame();
      await nextFrame();
      if (!cardRef.current) throw new Error('share card not mounted');
      return await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
    } finally {
      layoutWaiter.current = null;
      if (alive.current) setMounted(false);
    }
  }, []);

  return { cardRef, mounted, onLayout, capture };
}

interface HostProps {
  mounted: boolean;
  onLayout: () => void;
  children: ReactNode;
}

export function ShareCaptureHost({ mounted, onLayout, children }: HostProps) {
  if (!mounted) return null;
  return (
    <View style={styles.host} pointerEvents="none" collapsable={false} onLayout={onLayout}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, top: 0, opacity: 0.01 },
});
