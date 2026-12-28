import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSettingsStore } from '../../store/useSettingsStore';
import { maxFontScale, textStyles, useTheme } from '../../theme';
import { splitAmount, Tone } from './format';

export interface HeroNumberProps {
  amount: number;
  tone?: Tone;
  label?: string;
  align?: 'left' | 'center';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const PREFIX_SCALE = 0.5;

export function HeroNumber({
  amount,
  tone = 'neutral',
  label,
  align = 'left',
  accessibilityLabel,
  style,
  testID,
}: HeroNumberProps) {
  const colors = useTheme();
  useSettingsStore((s) => s.currencyCode);
  const { symbol, number } = splitAmount(Math.abs(amount));
  const fg = tone === 'in' ? colors.moneyIn : tone === 'out' ? colors.moneyOut : colors.textPrimary;
  const center = align === 'center';

  return (
    <View style={[center && styles.center, style]} testID={testID}>
      {!!label && (
        <Text
          style={[
            textStyles.label,
            styles.label,
            { color: colors.textSecondary },
            center && styles.textCenter,
          ]}
          maxFontSizeMultiplier={maxFontScale.label}
        >
          {label}
        </Text>
      )}
      <Text
        style={[textStyles.heroAmount, { color: fg }, center && styles.textCenter]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={maxFontScale.heroAmount}
        accessibilityLabel={accessibilityLabel ?? `${symbol} ${number}`}
      >
        <Text
          style={[textStyles.currencyPrefix, styles.prefix, { color: colors.textSecondary }]}
          maxFontSizeMultiplier={maxFontScale.currencyPrefix}
        >
          {symbol}
        </Text>
        {` ${number}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  textCenter: { textAlign: 'center' },
  label: { marginBottom: 4 },
  prefix: {
    fontFamily: textStyles.heroAmount.fontFamily,
    fontSize: textStyles.heroAmount.fontSize * PREFIX_SCALE,
  },
});
