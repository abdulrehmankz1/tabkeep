import { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { fontFamily, spacing, ThemeColors, useTheme } from '../theme';

interface WordmarkProps {
  size?: number;
  showName?: boolean;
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

export function Wordmark({ size = 26, showName = true }: WordmarkProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="TabKeep">
      <BrandMark size={size} />
      {showName && <Text style={[styles.text, { fontSize: Math.max(17, size * 0.62) }]}>TabKeep</Text>}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
    },
    text: {
      color: colors.textPrimary,
      fontFamily: fontFamily.headingBold,
      letterSpacing: -0.3,
    },
  });
