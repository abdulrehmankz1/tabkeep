import { Image, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fontFamily, useTheme } from '../theme';

interface WordmarkProps {
  size?: number;
  color?: string;
  maxFontSizeMultiplier?: number;
  style?: StyleProp<TextStyle>;
}

export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/icon.png')}
      style={{ width: size, height: size, borderRadius: size * 0.26 }}
      accessibilityIgnoresInvertColors
      accessible={false}
    />
  );
}

export function BrandTile({ size = 56 }: { size?: number }) {
  const colors = useTheme();
  const glyph = Math.round(size * 0.54);
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: size * 0.29, backgroundColor: colors.onAccent },
      ]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width={glyph}
        height={glyph}
        viewBox="0 0 24 24"
        fill="none"
        stroke={colors.accent}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M7 3h10v18l-5-4-5 4z" />
      </Svg>
    </View>
  );
}

export function Wordmark({ size = 26, color, maxFontSizeMultiplier = 1.2, style }: WordmarkProps) {
  const colors = useTheme();
  return (
    <Text
      style={[
        styles.text,
        { fontSize: size, lineHeight: Math.round(size * 1.25), color: color ?? colors.textPrimary },
        style,
      ]}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      accessibilityRole="image"
      accessibilityLabel="TabKeep"
    >
      TabKeep
    </Text>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: fontFamily.bold,
    letterSpacing: -0.2,
  },
});
