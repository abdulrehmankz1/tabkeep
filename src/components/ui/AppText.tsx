import { StyleProp, Text, TextProps, TextStyle } from 'react-native';
import { maxFontScale, textStyles, ThemeColors, TypeRole, useTheme } from '../../theme';

export type TextTone = 'primary' | 'secondary' | 'tertiary' | 'in' | 'out' | 'onAccent' | 'onBrand';

export function toneColor(tone: TextTone, colors: ThemeColors): string {
  switch (tone) {
    case 'secondary':
      return colors.textSecondary;
    case 'tertiary':
      return colors.textTertiary;
    case 'in':
      return colors.moneyIn;
    case 'out':
      return colors.moneyOut;
    case 'onAccent':
      return colors.onAccent;
    case 'onBrand':
      return colors.onBrand;
    default:
      return colors.textPrimary;
  }
}

export interface AppTextProps extends Omit<TextProps, 'style'> {
  variant?: TypeRole;
  tone?: TextTone;
  color?: string;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
}

export function AppText({
  variant = 'body',
  tone = 'primary',
  color,
  align,
  style,
  ...rest
}: AppTextProps) {
  const colors = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={maxFontScale[variant]}
      {...rest}
      style={[
        textStyles[variant],
        { color: color ?? toneColor(tone, colors) },
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
