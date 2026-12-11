export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  heading: 'Inter_700Bold',
  headingRegular: 'Inter_400Regular',
  headingMedium: 'Inter_500Medium',
  headingSemiBold: 'Inter_600SemiBold',
  headingBold: 'Inter_700Bold',
  headingItalic: 'Inter_400Regular',
  mono: 'Inter_500Medium',
  monoRegular: 'Inter_400Regular',
  monoMedium: 'Inter_500Medium',
  monoSemiBold: 'Inter_600SemiBold',
  amount: 'Inter_600SemiBold',
  urdu: 'NotoNastaliqUrdu_400Regular',
  urduSemiBold: 'NotoNastaliqUrdu_600SemiBold',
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
  display: 40,
  heroAmount: 38,
  screenTitle: 24,
  sheetTitle: 20,
  title: 18,
  subtitle: 17,
  button: 16,
  input: 16,
  body: 15,
  listItem: 15,
  label: 13,
  caption: 13,
  meta: 12,
  micro: 12,
};

export const tabularNums = {
  fontVariant: ['tabular-nums', 'lining-nums'] as ('tabular-nums' | 'lining-nums')[],
};

const numVariant = ['tabular-nums', 'lining-nums'] as ('tabular-nums' | 'lining-nums')[];

export const textStyles = {
  display: { fontFamily: fontFamily.headingBold, fontSize: 40, lineHeight: 46, letterSpacing: -0.6 },
  heroAmount: { fontFamily: fontFamily.monoSemiBold, fontSize: 38, lineHeight: 46, letterSpacing: -0.5, fontVariant: numVariant },
  screenTitle: { fontFamily: fontFamily.headingBold, fontSize: 24, lineHeight: 32, letterSpacing: -0.3 },
  sheetTitle: { fontFamily: fontFamily.headingSemiBold, fontSize: 20, lineHeight: 28, letterSpacing: -0.1 },
  title: { fontFamily: fontFamily.headingSemiBold, fontSize: 18, lineHeight: 25, letterSpacing: 0 },
  subtitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 17, lineHeight: 24, letterSpacing: 0 },
  bodyLarge: { fontFamily: fontFamily.body, fontSize: 17, lineHeight: 24, letterSpacing: 0 },
  body: { fontFamily: fontFamily.body, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  bodyMedium: { fontFamily: fontFamily.bodyMedium, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  bodyStrong: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  listItem: { fontFamily: fontFamily.bodyMedium, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  caption: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  meta: { fontFamily: fontFamily.bodyMedium, fontSize: 12, lineHeight: 17, letterSpacing: 0 },
  stamp: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  tabLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  button: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  input: { fontFamily: fontFamily.body, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  numericSmall: { fontFamily: fontFamily.bodyMedium, fontSize: 13, lineHeight: 18, letterSpacing: 0, fontVariant: numVariant },
  numeric: { fontFamily: fontFamily.monoMedium, fontSize: 16, lineHeight: 22, letterSpacing: 0, fontVariant: numVariant },
  numericMedium: { fontFamily: fontFamily.monoSemiBold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2, fontVariant: numVariant },
  numericLarge: { fontFamily: fontFamily.monoSemiBold, fontSize: 26, lineHeight: 32, letterSpacing: -0.4, fontVariant: numVariant },
  currencyPrefix: { fontFamily: fontFamily.monoMedium, letterSpacing: 0, fontVariant: numVariant },
};

export type TypeRole = keyof typeof textStyles;

export const maxFontScale: Record<TypeRole, number> = {
  display: 1.1,
  heroAmount: 1.15,
  screenTitle: 1.2,
  sheetTitle: 1.25,
  title: 1.3,
  subtitle: 1.3,
  bodyLarge: 1.3,
  body: 1.35,
  bodyMedium: 1.35,
  bodyStrong: 1.35,
  listItem: 1.35,
  label: 1.3,
  caption: 1.3,
  meta: 1.25,
  stamp: 1.15,
  tabLabel: 1.15,
  button: 1.25,
  input: 1.3,
  numericSmall: 1.3,
  numeric: 1.3,
  numericMedium: 1.2,
  numericLarge: 1.15,
  currencyPrefix: 1.2,
};

export function typeRole(role: TypeRole) {
  return { style: textStyles[role], maxFontSizeMultiplier: maxFontScale[role] };
}
