import { useMemo } from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { formatAmount } from '../../lib/money';
import { getCurrentCurrency } from '../../store/useSettingsStore';
import { fontFamily, textStyles, ThemeColors, useTheme } from '../../theme';

export function formatFigure(paisas: number): string {
  const { symbol } = getCurrentCurrency();
  const full = formatAmount(Math.abs(paisas));
  return full.startsWith(symbol) ? full.slice(symbol.length).trim() : full;
}

export function MarginRule({ vertical = true, style }: { vertical?: boolean; style?: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  return (
    <View
      style={[
        vertical
          ? { width: 3, alignSelf: 'stretch', borderLeftWidth: 1, borderRightWidth: 1 }
          : { height: 3, alignSelf: 'stretch', borderTopWidth: 1, borderBottomWidth: 1 },
        { borderColor: colors.ledgerMargin },
        style,
      ]}
    />
  );
}

interface MoneyProps {
  paisas: number;
  size: number;
  color: string;
  weight?: 'medium' | 'semiBold';
  align?: 'left' | 'center' | 'right';
  style?: StyleProp<TextStyle>;
}

export function Money({ paisas, size, color, weight = 'semiBold', align = 'left', style }: MoneyProps) {
  const { symbol } = getCurrentCurrency();
  return (
    <Text
      style={[
        {
          color,
          fontSize: size,
          fontFamily: weight === 'semiBold' ? fontFamily.monoSemiBold : fontFamily.monoMedium,
          textAlign: align,
          letterSpacing: size >= 30 ? -0.6 : 0,
          fontVariant: ['tabular-nums', 'lining-nums'],
        },
        style,
      ]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
    >
      <Text style={{ fontSize: Math.max(12, Math.round(size * 0.36)), fontFamily: fontFamily.monoMedium, opacity: 0.8 }}>
        {symbol}{' '}
      </Text>
      {formatFigure(paisas)}
    </Text>
  );
}

export function LedgerAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Text style={[styles.initial, { fontSize: Math.round(size * 0.44) }]}>{initial || '?'}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    avatar: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.brandSoft,
    },
    initial: {
      ...textStyles.title,
      fontFamily: fontFamily.headingSemiBold,
      color: colors.brand,
      lineHeight: undefined,
    },
  });
