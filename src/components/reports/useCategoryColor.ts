import { useCallback } from 'react';
import { resolveCategory } from '../../lib/categories';
import { useCategoriesStore } from '../../store/useCategoriesStore';
import { useResolvedTheme } from '../../theme';

export function useCategoryColor() {
  const mode = useResolvedTheme();
  const customs = useCategoriesStore((s) => s.customs);
  return useCallback(
    (name: string, fallback?: string) => {
      const meta = resolveCategory(name, customs, mode === 'light');
      return meta.kind === 'unknown' ? (fallback ?? meta.color) : meta.color;
    },
    [mode, customs],
  );
}
