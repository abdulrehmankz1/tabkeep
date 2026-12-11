import { useCallback } from 'react';
import { useResolvedTheme } from '../../theme';
import { chartPalette, chartPaletteLight } from '../../theme/colors';

export function useChartPalette() {
  const palette = useResolvedTheme() === 'light' ? chartPaletteLight : chartPalette;
  return useCallback((index: number) => palette[index % palette.length], [palette]);
}
