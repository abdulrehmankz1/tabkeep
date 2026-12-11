import type { CameraView } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  AUTO_CONFIG,
  AutoEvent,
  AutoPhase,
  autoReducer,
  initialAutoState,
  isStill,
  MinText,
  MotionSample,
  pushSample,
} from './autoCapture';
import { measureClarity, takeProbePhoto } from './autoCaptureProbe';
import { haptics } from './haptics';

// Loaded lazily so a build without the sensors native module just hides Auto instead of crashing.
type DeviceMotionModule = typeof import('expo-sensors').DeviceMotion;
let DeviceMotion: DeviceMotionModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DeviceMotion = require('expo-sensors').DeviceMotion as DeviceMotionModule;
} catch {
  DeviceMotion = null;
}

interface AutoCaptureOptions {
  enabled: boolean;
  /** False while a preview, processing or dialog is shown. */
  active: boolean;
  cameraRef: RefObject<CameraView | null>;
  /** Set while a manual capture or gallery pick is in flight. */
  busyRef: RefObject<boolean>;
  minText: MinText;
  onCapture: () => Promise<void> | void;
}

export function useAutoCapture({ enabled, active, cameraRef, busyRef, minText, onCapture }: AutoCaptureOptions) {
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [available, setAvailable] = useState(false);
  const [phase, setPhase] = useState<AutoPhase>('idle');
  const stateRef = useRef(initialAutoState);
  const samplesRef = useRef<MotionSample[]>([]);
  const shotRef = useRef<Promise<unknown> | null>(null);
  const genRef = useRef(0);
  const latestRef = useRef({ minText, onCapture });

  useEffect(() => {
    latestRef.current = { minText, onCapture };
  });

  const dispatch = useCallback((event: AutoEvent) => {
    const next = autoReducer(stateRef.current, event);
    stateRef.current = next;
    setPhase(next.phase);
  }, []);

  useEffect(() => {
    let alive = true;
    if (DeviceMotion) {
      DeviceMotion.isAvailableAsync()
        .then((ok) => alive && setAvailable(ok))
        .catch(() => alive && setAvailable(false));
    }
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const running = enabled && active && focused && appActive && available;

  useEffect(() => {
    if (!running || !DeviceMotion) return;
    DeviceMotion.setUpdateInterval(AUTO_CONFIG.sampleIntervalMs);
    const sub = DeviceMotion.addListener((m) => {
      const g = m.accelerationIncludingGravity;
      if (!g) return;
      const r = m.rotationRate;
      const now = Date.now();
      samplesRef.current = pushSample(samplesRef.current, {
        t: now,
        ax: g.x,
        ay: g.y,
        az: g.z,
        rot: r ? Math.hypot(r.alpha, r.beta, r.gamma) : 0,
      });
      dispatch({ type: 'motion', still: isStill(samplesRef.current), now });
    });
    return () => {
      sub.remove();
      genRef.current += 1;
      samplesRef.current = [];
      dispatch({ type: 'reset', now: Date.now() });
    };
  }, [running, dispatch]);

  useEffect(() => {
    if (phase === 'countdown') haptics.select();
    if (phase === 'capture') {
      Promise.resolve(latestRef.current.onCapture())
        .catch(() => undefined)
        .finally(() => dispatch({ type: 'captured', now: Date.now() }));
    }
    if (phase !== 'probing') return;
    const gen = genRef.current;
    const camera = cameraRef.current;
    if (!camera || busyRef.current) {
      dispatch({ type: 'probeFailed', now: Date.now() });
      return;
    }
    const shot = takeProbePhoto(camera);
    shotRef.current = shot;
    shot
      .then(async (photo) => {
        shotRef.current = null;
        if (!photo) throw new Error('no probe');
        const clear = await measureClarity(photo, latestRef.current.minText);
        if (gen === genRef.current) dispatch({ type: 'probeResult', clear, now: Date.now() });
      })
      .catch(() => {
        shotRef.current = null;
        if (gen === genRef.current) dispatch({ type: 'probeFailed', now: Date.now() });
      });
  }, [phase, cameraRef, busyRef, dispatch]);

  // Cancels any pending auto step and waits until the camera is free for a manual shot.
  const settle = useCallback(async () => {
    if (stateRef.current.phase !== 'capture') {
      genRef.current += 1;
      dispatch({ type: 'reset', now: Date.now() });
    }
    await shotRef.current?.catch(() => undefined);
  }, [dispatch]);

  return { phase, available, running, settle };
}
