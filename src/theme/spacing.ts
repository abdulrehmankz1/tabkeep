export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  screen: 20,
  card: 20,
  section: 24,
  groupGap: 8,
  stackGap: 12,
};

export const radius = {
  card: 16,
  button: 999,
  full: 999,
  pill: 999,
  xs: 8,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 28,
  sheet: 28,
  input: 12,
  tile: 12,
  key: 12,
  chip: 999,
  stamp: 8,
};

export const borderWidth = {
  hairline: 1,
  strong: 1.5,
  underline: 2,
  stamp: 2,
  margin: 3,
};

export const minTouchTarget = 48;

export const controlHeight = {
  button: 52,
  buttonSmall: 40,
  dialogButton: 48,
  input: 52,
  search: 48,
  chip: 36,
  header: 56,
  row: 56,
  rowWithMeta: 64,
  iconButton: 48,
};

export const navLayout = {
  barHeight: 64,
  fabSize: 56,
  fabRing: 64,
  fabLift: 20,
  pillWidth: 56,
  pillHeight: 32,
};

export const shadows = {
  none: { shadowOpacity: 0, elevation: 0 },
  floating: {
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    shadowOpacity: 1,
    elevation: 8,
  },
};

export const motion = {
  easing: [0.2, 0.8, 0.2, 1] as const,
  sheet: 220,
  push: 220,
  stamp: 200,
  fade: 200,
  press: 70,
};
