// 8pt grid — all spacing in multiples of 8 (4 allowed for tight cases).
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
};

export const radius = {
  card: 16,
  button: 12,
  full: 9999,
  xs: 2,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  chip: 10,
  stamp: 6,
};

export const borderWidth = {
  hairline: 1,
  strong: 1.5,
  stamp: 2,
  margin: 3,
};

export const minTouchTarget = 44;

export const motion = {
  easing: [0.2, 0.8, 0.2, 1] as const,
  sheet: 360,
  push: 340,
  stamp: 320,
  fade: 280,
  press: 70,
};
