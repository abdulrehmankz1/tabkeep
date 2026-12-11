import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { controlHeight, maxFontScale, radius, spacing, textStyles, useTheme } from '../../theme';
import { Icon, IconName } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { Hairline, useCardGutter, useInCard } from './Card';

export const ICON_TILE = 40;

export interface RowProps {
  title: string;
  meta?: string;
  leading?: ReactNode;
  icon?: IconName;
  iconColor?: string;
  trailing?: ReactNode;
  value?: string;
  valueColor?: string;
  chevron?: boolean;
  selected?: boolean;
  danger?: boolean;
  disabled?: boolean;
  last?: boolean;
  titleLines?: number;
  minHeight?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconTile({
  icon,
  color,
  background,
  size = ICON_TILE,
}: {
  icon: IconName;
  color?: string;
  background?: string;
  size?: number;
}) {
  const colors = useTheme();
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, backgroundColor: background ?? colors.bgSurfaceAlt },
      ]}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} color={color ?? colors.textPrimary} />
    </View>
  );
}

export function Row({
  title,
  meta,
  leading,
  icon,
  iconColor,
  trailing,
  value,
  valueColor,
  chevron,
  selected,
  danger,
  disabled,
  last,
  titleLines,
  minHeight,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: RowProps) {
  const colors = useTheme();
  const inCard = useInCard();
  const gutter = useCardGutter();
  const interactive = !!(onPress || onLongPress) && !disabled;
  const tint = danger ? colors.moneyOut : colors.textPrimary;
  const showChevron = chevron ?? (!!onPress && selected === undefined);
  const height = minHeight ?? (meta ? controlHeight.rowWithMeta : controlHeight.row);

  return (
    <View>
      <PressableScale
        scaleTo={1}
        underlayColor={interactive ? colors.bgPressed : undefined}
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={!interactive}
        testID={testID}
        accessibilityRole={selected === undefined ? (interactive ? 'button' : 'text') : 'radio'}
        accessibilityState={
          selected === undefined ? { disabled: !!disabled } : { selected, disabled: !!disabled }
        }
        accessibilityLabel={accessibilityLabel ?? [title, value, meta].filter(Boolean).join(', ')}
        accessibilityHint={accessibilityHint}
        style={[
          styles.row,
          { minHeight: height, paddingHorizontal: gutter },
          disabled && styles.disabled,
          style,
        ]}
      >
        {leading ??
          (icon ? (
            <IconTile
              icon={icon}
              color={iconColor ?? tint}
              background={danger ? colors.moneyOutSoft : undefined}
            />
          ) : null)}
        <View style={styles.body}>
          <Text
            style={[styles.title, { color: tint }]}
            numberOfLines={titleLines}
            maxFontSizeMultiplier={maxFontScale.listItem}
          >
            {title}
          </Text>
          {!!meta && (
            <Text
              style={[styles.meta, { color: colors.textTertiary }]}
              maxFontSizeMultiplier={maxFontScale.meta}
            >
              {meta}
            </Text>
          )}
        </View>
        {!!value && (
          <Text
            style={[styles.value, { color: valueColor ?? colors.textSecondary }]}
            maxFontSizeMultiplier={maxFontScale.caption}
          >
            {value}
          </Text>
        )}
        {trailing}
        {selected ? <Icon name="check" size={20} color={colors.textPrimary} /> : null}
        {showChevron ? <Icon name="chevronright" size={18} color={colors.textTertiary} /> : null}
      </PressableScale>
      {!inCard && !last && <Hairline />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    paddingVertical: spacing.sm,
  },
  disabled: { opacity: 0.5 },
  tile: { borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...textStyles.listItem },
  meta: { ...textStyles.meta },
  value: { ...textStyles.caption, maxWidth: '50%', textAlign: 'right' },
});
