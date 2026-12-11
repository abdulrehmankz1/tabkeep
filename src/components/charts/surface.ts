import { borderWidth, useResolvedTheme, useTheme } from '../../theme';
import { chartPalette, chartPaletteLight } from '../../theme/colors';

export function useCardSurface() {
  const colors = useTheme();
  return {
    backgroundColor: colors.bgSurface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.borderSoft,
  };
}

export function useChartTone(): (index: number) => string {
  const palette = useResolvedTheme() === 'light' ? chartPaletteLight : chartPalette;
  return (index: number) => palette[index % palette.length];
}
