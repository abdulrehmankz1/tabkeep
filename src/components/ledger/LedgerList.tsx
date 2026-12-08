import { Children, isValidElement, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { borderWidth, fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';

export function LedgerSection({ label, children }: { label?: string; children: React.ReactNode }) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const rows = Children.toArray(children).filter(isValidElement);

  return (
    <View style={styles.section}>
      {!!label && (
        <Text style={styles.label} accessibilityRole="header">
          {label}
        </Text>
      )}
      <View style={styles.card}>
        {rows.map((child, index) => (
          <View key={child.key ?? index} style={index < rows.length - 1 && styles.ruled}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

export function DoubleRule({ tone = 'rule' }: { tone?: 'rule' | 'margin' }) {
  const colors = useTheme();
  const color = tone === 'margin' ? colors.ledgerMargin : colors.rule;
  return (
    <View
      style={{ height: 4, borderTopWidth: borderWidth.hairline, borderBottomWidth: borderWidth.hairline, borderColor: color }}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

interface LedgerRowProps {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  selected?: boolean;
  danger?: boolean;
  chevron?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  trailing?: React.ReactNode;
}

export function LedgerRow({
  icon,
  iconColor,
  title,
  subtitle,
  value,
  selected,
  danger,
  chevron = true,
  disabled,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  trailing,
}: LedgerRowProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const tint = danger ? colors.moneyOut : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityState={selected === undefined ? { disabled } : { selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? [title, value, subtitle].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
    >
      {!!icon && <Icon name={icon} size={20} color={iconColor ?? (danger ? colors.moneyOut : colors.textSecondary)} />}
      <View style={styles.text}>
        <Text style={[styles.title, { color: tint }]} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {!!value && (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      )}
      {trailing}
      {selected !== undefined ? (
        <View style={[styles.radio, selected && styles.radioOn]}>
          {selected && <Icon name="check" size={14} color={colors.onBrand} />}
        </View>
      ) : (
        chevron && !!onPress && <Icon name="chevronright" size={16} color={colors.textTertiary} />
      )}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    section: {
      marginTop: spacing.lg,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      paddingHorizontal: spacing.md - spacing.xs,
      overflow: 'hidden',
    },
    ruled: {
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md - spacing.xs,
      minHeight: 52,
      paddingVertical: spacing.sm,
      marginHorizontal: -(spacing.md - spacing.xs),
      paddingHorizontal: spacing.md - spacing.xs,
    },
    pressed: {
      backgroundColor: colors.raised,
    },
    disabled: {
      opacity: 0.5,
    },
    text: {
      flex: 1,
      gap: 2,
    },
    title: {
      ...textStyles.listItem,
    },
    subtitle: {
      ...textStyles.caption,
      color: colors.textTertiary,
    },
    value: {
      fontFamily: fontFamily.body,
      fontSize: 14,
      color: colors.textTertiary,
      maxWidth: '45%',
    },
    radio: {
      width: 22,
      height: 22,
      borderRadius: radius.full,
      borderWidth: borderWidth.strong,
      borderColor: colors.rule,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOn: {
      backgroundColor: colors.brand,
      borderColor: colors.brand,
    },
  });
