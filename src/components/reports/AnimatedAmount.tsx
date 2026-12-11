import { useEffect, useRef, useState } from 'react';
import { StyleProp, TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { formatAmount } from '../../lib/money';
import { MoneyText } from './ledger';

interface Props {
  value: number;
  style?: StyleProp<TextStyle>;
  size: number;
  prefixColor?: string;
  duration?: number;
  maxFontSizeMultiplier?: number;
}

export function AnimatedAmount({ value, style, size, prefixColor, duration = 700, maxFontSizeMultiplier }: Props) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? value : 0);
  const fromRef = useRef(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) {
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (value - from) * eased);
      fromRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduceMotion]);

  return <MoneyText text={formatAmount(reduceMotion ? value : shown)} style={style} size={size} prefixColor={prefixColor} maxFontSizeMultiplier={maxFontSizeMultiplier} />;
}
