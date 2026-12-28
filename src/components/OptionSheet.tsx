import { Pressable, StyleSheet, Text, View } from 'react-native';
import { maxFontScale, spacing, textStyles, useTheme } from '../theme';
import type { IconName } from './icons';
import { BottomSheet } from './ui/BottomSheet';
import { Card, useCardGutter } from './ui/Card';
import { IconTile } from './ui/Row';

export interface SheetOption {
  key: string;
  icon: IconName;
  title: string;
  body?: string;
  iconColor?: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export function OptionRow({ option }: { option: SheetOption }) {
  const colors = useTheme();
  const gutter = useCardGutter();
  const tint = option.danger ? colors.moneyOut : colors.textPrimary;
  return (
    <Pressable
      onPress={option.onPress}
      disabled={option.disabled}
      testID={`option-${option.key}`}
      accessibilityRole="button"
      accessibilityLabel={option.body ? `${option.title}. ${option.body}` : option.title}
      accessibilityState={{ disabled: !!option.disabled }}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: gutter },
        pressed && { backgroundColor: colors.bgPressed },
        option.disabled && styles.disabled,
      ]}
    >
      <IconTile
        icon={option.icon}
        color={option.iconColor ?? tint}
        background={option.danger ? colors.moneyOutSoft : undefined}
      />
      <View style={styles.body}>
        <Text
          style={[styles.title, { color: tint }]}
          maxFontSizeMultiplier={maxFontScale.bodyMedium}
        >
          {option.title}
        </Text>
        {!!option.body && (
          <Text
            style={[styles.caption, { color: colors.textSecondary }]}
            maxFontSizeMultiplier={maxFontScale.caption}
          >
            {option.body}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

export interface OptionSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: SheetOption[];
  onClose: () => void;
}

export function OptionSheet({ visible, title, subtitle, options, onClose }: OptionSheetProps) {
  return (
    <BottomSheet dismissKeyboard visible={visible} title={title} subtitle={subtitle} onClose={onClose}>
      <Card style={styles.card}>
        {options.map((o) => (
          <OptionRow key={o.key} option={o} />
        ))}
      </Card>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: 60,
    paddingVertical: spacing.sm + 2,
  },
  disabled: { opacity: 0.5 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...textStyles.bodyStrong },
  caption: { ...textStyles.caption },
});
