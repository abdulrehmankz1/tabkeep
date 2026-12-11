import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSettingsStore } from '../../store/useSettingsStore';
import { maxFontScale, textStyles, useTheme } from '../../theme';
import { splitAmount, Tone } from './format';
import { useCountUp } from './useCountUp';

export interface HeroNumberProps {
  amount: number;
  tone?: Tone;
  label?: string;
  animate?: boolean;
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
  animate = false,
  align = 'left',
  accessibilityLabel,
  style,
  testID,
}: HeroNumberProps) {
  const colors = useTheme();
  useSettingsStore((s) => s.currencyCode);
  const shown = useCountUp(Math.abs(amount), animate);
  const { symbol, number } = splitAmount(shown);
  const final = splitAmount(Math.abs(amount));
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
        accessibilityLabel={accessibilityLabel ?? `${final.symbol} ${final.number}`}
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
