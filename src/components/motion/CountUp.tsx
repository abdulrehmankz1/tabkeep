import { ComponentProps } from 'react';
import { AnimatedAmount } from '../reports/AnimatedAmount';

export function CountUp({ duration = 400, ...rest }: ComponentProps<typeof AnimatedAmount>) {
  return <AnimatedAmount duration={duration} {...rest} />;
}
