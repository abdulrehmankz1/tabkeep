import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  borderWidth,
  fontFamily,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { Icon } from '../icons';

export interface BalancePairProps {
  receive: number;
  pay: number;
  receiveCount: number;
  payCount: number;
  onPressReceive?: () => void;
  onPressPay?: () => void;
  style?: StyleProp<ViewStyle>;
}

interface SideProps {
  side: 'receive' | 'pay';
  amount: number;
  count: number;
  onPress?: () => void;
}

function Side({ side, amount, count, onPress }: SideProps) {
  const t = useT();
  const colors = useTheme();
  const receive = side === 'receive';
  const tint = receive ? colors.moneyIn : colors.moneyOut;
  const label = t(receive ? 'common.balance.receive' : 'common.balance.pay');
  const meta = t(receive ? 'common.balance.fromPeople' : 'common.balance.toPeople', { count });
  const value = formatAmount(Math.abs(amount));

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.side,
        { backgroundColor: receive ? colors.moneyInSoft : colors.moneyOutSoft, borderColor: tint },
        pressed && styles.pressed,
      ]}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${label}, ${value}, ${meta}`}
    >
      <View style={styles.labelRow}>
        <Icon name={receive ? 'arrowdown' : 'arrowup'} size={16} color={tint} strokeWidth={2.2} />
        <Text
          style={[styles.label, { color: tint }]}
          maxFontSizeMultiplier={maxFontScale.label}
        >
          {label}
        </Text>
      </View>
      <Text
        style={[styles.amount, { color: tint }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={maxFontScale.numericLarge}
      >
        {value}
      </Text>
      <View style={styles.metaRow}>
        <Text
          style={[styles.meta, { color: colors.textSecondary }]}
          maxFontSizeMultiplier={maxFontScale.meta}
        >
          {meta}
        </Text>
        {!!onPress && <Icon name="chevronright" size={16} color={colors.textSecondary} />}
      </View>
    </Pressable>
  );
}

export function BalancePair({
  receive,
  pay,
  receiveCount,
  payCount,
  onPressReceive,
  onPressPay,
  style,
}: BalancePairProps) {
  useSettingsStore((s) => s.currencyCode);
  return (
    <View style={[styles.pair, style]}>
      <Side side="receive" amount={receive} count={receiveCount} onPress={onPressReceive} />
      <Side side="pay" amount={pay} count={payCount} onPress={onPressPay} />
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.stackGap },
  side: {
    flex: 1,
    minHeight: 112,
    padding: spacing.stackGap + 2,
    borderRadius: radius.card,
    borderWidth: borderWidth.strong,
    gap: spacing.xs,
    justifyContent: 'space-between',
  },
  pressed: { opacity: 0.8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { ...textStyles.label, fontFamily: fontFamily.bold, flexShrink: 1 },
  amount: { ...textStyles.numericLarge, fontFamily: fontFamily.bold },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  meta: { ...textStyles.meta, flexShrink: 1 },
});
