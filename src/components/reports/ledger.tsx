import { StyleProp, Text, TextStyle } from 'react-native';
import { maxFontScale, textStyles, useTheme } from '../../theme';

function splitAmount(text: string): { sign: string; symbol: string; digits: string } {
  const match = /^(-?)(\S+)\s(.+)$/.exec(text);
  if (!match) return { sign: '', symbol: '', digits: text };
  return { sign: match[1], symbol: match[2], digits: match[3] };
}

export function MoneyText({
  text,
  style,
  size,
  prefixColor,
  maxFontSizeMultiplier = maxFontScale.numeric,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  size: number;
  prefixColor?: string;
  maxFontSizeMultiplier?: number;
}) {
  const colors = useTheme();
  const { sign, symbol, digits } = splitAmount(text);
  return (
    <Text style={style} accessibilityLabel={text} numberOfLines={1} maxFontSizeMultiplier={maxFontSizeMultiplier}>
      {symbol ? (
        <Text style={[textStyles.currencyPrefix, { fontSize: Math.max(12, Math.round(size / 2)), color: prefixColor ?? colors.textTertiary }]}>
          {`${symbol} `}
        </Text>
      ) : null}
      {sign}
      {digits}
    </Text>
  );
}
