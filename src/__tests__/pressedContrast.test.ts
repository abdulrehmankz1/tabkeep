import { darkColors, lightColors } from '../theme/colors';

function luminance(hex: string) {
  const ch = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function ratio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe('bgPressed token', () => {
  it.each([
    ['dark', darkColors],
    ['light', lightColors],
  ])('stays distinguishable from tiles, tracks, hairlines and surfaces (%s)', (_, c) => {
    for (const other of [c.bgSurfaceAlt, c.borderSoft, c.bgSurface, c.bgPrimary]) {
      expect(ratio(c.bgPressed, other)).toBeGreaterThan(1.05);
    }
  });
});
