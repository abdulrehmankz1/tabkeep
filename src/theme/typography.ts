export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  heading: 'SpaceGrotesk_700Bold',
  headingRegular: 'SpaceGrotesk_400Regular',
  headingMedium: 'SpaceGrotesk_500Medium',
  headingSemiBold: 'SpaceGrotesk_600SemiBold',
  headingBold: 'SpaceGrotesk_700Bold',
  mono: 'Inter_500Medium',
  monoRegular: 'Inter_400Regular',
  monoMedium: 'Inter_500Medium',
  monoSemiBold: 'Inter_600SemiBold',
};

export type FontRole = 'body' | 'heading' | 'mono';
type Weight = '400' | '500' | '600' | '700';

const FAMILY_BY_ROLE: Record<FontRole, Record<Weight, string>> = {
  body: {
    '400': fontFamily.body,
    '500': fontFamily.bodyMedium,
    '600': fontFamily.bodySemiBold,
    '700': fontFamily.bodyBold,
  },
  heading: {
    '400': fontFamily.headingRegular,
    '500': fontFamily.headingMedium,
    '600': fontFamily.headingSemiBold,
    '700': fontFamily.headingBold,
  },
  mono: {
    '400': fontFamily.monoRegular,
    '500': fontFamily.monoMedium,
    '600': fontFamily.monoSemiBold,
    '700': fontFamily.monoSemiBold,
  },
};

export function fontFor(role: FontRole, weight: string | number | undefined = '400'): string {
  const w = String(weight ?? '400');
  const n = w === 'bold' ? 700 : w === 'normal' ? 400 : Number(w) || 400;
  const key: Weight = n >= 700 ? '700' : n >= 600 ? '600' : n >= 500 ? '500' : '400';
  return FAMILY_BY_ROLE[role][key];
}

export const fontSize = {
  heroAmount: 38,
  screenTitle: 26,
  body: 15,
  listItem: 15,
  caption: 12,
  display: 42,
  title: 18,
  label: 12,
  micro: 12,
};

export const tabularNums = {
  fontVariant: ['tabular-nums', 'lining-nums'] as ('tabular-nums' | 'lining-nums')[],
};

const numVariant = ['tabular-nums', 'lining-nums'] as ('tabular-nums' | 'lining-nums')[];

export const textStyles = {
  display: { fontFamily: fontFamily.headingBold, fontSize: 42, lineHeight: 46, letterSpacing: -0.9 },
  heroAmount: { fontFamily: fontFamily.monoSemiBold, fontSize: 38, lineHeight: 44, letterSpacing: -0.8, fontVariant: numVariant },
  screenTitle: { fontFamily: fontFamily.headingBold, fontSize: 26, lineHeight: 30, letterSpacing: -0.4 },
  title: { fontFamily: fontFamily.headingSemiBold, fontSize: 18, lineHeight: 22, letterSpacing: 0 },
  sheetTitle: { fontFamily: fontFamily.headingSemiBold, fontSize: 20, lineHeight: 24, letterSpacing: 0 },
  body: { fontFamily: fontFamily.body, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  bodyStrong: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  listItem: { fontFamily: fontFamily.bodyMedium, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  caption: { fontFamily: fontFamily.body, fontSize: 12, lineHeight: 17, letterSpacing: 0 },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 1, textTransform: 'uppercase' as const },
  button: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  numeric: { fontFamily: fontFamily.monoMedium, fontSize: 15, lineHeight: 20, letterSpacing: 0, fontVariant: numVariant },
  numericSmall: { fontFamily: fontFamily.bodyMedium, fontSize: 12, lineHeight: 17, letterSpacing: 0, fontVariant: numVariant },
  numericLarge: { fontFamily: fontFamily.monoSemiBold, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, fontVariant: numVariant },
  currencyPrefix: { fontFamily: fontFamily.monoMedium, letterSpacing: 0 },
  meta: { fontFamily: fontFamily.bodyMedium, fontSize: 12, lineHeight: 17, letterSpacing: 0 },
  stamp: { fontFamily: fontFamily.monoSemiBold, fontSize: 12, lineHeight: 17, letterSpacing: 1, textTransform: 'uppercase' as const },
};
