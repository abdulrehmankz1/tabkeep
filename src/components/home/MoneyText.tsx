import { StyleProp, Text, TextStyle } from 'react-native';
import { formatAmount } from '../../lib/money';
import { textStyles, useTheme } from '../../theme';

interface MoneyTextProps {
  paisas: number;
  style: StyleProp<TextStyle>;
  prefixSize: number;
  numberOfLines?: number;
}

export function splitAmount(formatted: string): [string, string] {
  const idx = formatted.indexOf(' ');
  if (idx <= 0) return ['', formatted];
  return [formatted.slice(0, idx), formatted.slice(idx + 1)];
}

export function MoneyText({ paisas, style, prefixSize, numberOfLines = 1 }: MoneyTextProps) {
  const colors = useTheme();
  const [prefix, value] = splitAmount(formatAmount(paisas));
  return (
    <Text style={style} numberOfLines={numberOfLines} adjustsFontSizeToFit minimumFontScale={0.7}>
      {prefix ? (
        <Text style={[textStyles.currencyPrefix, { fontSize: prefixSize, color: colors.textTertiary }]}>
          {`${prefix} `}
        </Text>
      ) : null}
      {value}
    </Text>
  );
}
