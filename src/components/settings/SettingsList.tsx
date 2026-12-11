import { Children, Fragment, isValidElement, ReactNode } from 'react';
import { Image, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { initialsFromName } from '../../lib/avatarColor';
import {
  borderWidth,
  controlHeight,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { Row, RowProps } from '../ui';

const TILE = 40;
const ROW_PAD = spacing.md;

export function SurfaceCard({
  children,
  padded,
  style,
}: {
  children: ReactNode;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
        padded && styles.cardPadded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.head}>
      <Text
        style={[styles.headText, { color: colors.textPrimary }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.subtitle}
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

export interface SettingsGroupProps {
  title?: string;
  children: ReactNode;
  inset?: number;
  style?: StyleProp<ViewStyle>;
}

export function SettingsGroup({ title, children, inset = ROW_PAD, style }: SettingsGroupProps) {
  const colors = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.group, style]}>
      {title ? <SectionTitle title={title} /> : null}
      <SurfaceCard>
        {items.map((child, i) => (
          <Fragment key={child.key ?? i}>
            {i > 0 && (
              <View
                style={[styles.divider, { marginLeft: inset, backgroundColor: colors.borderSoft }]}
                accessible={false}
                importantForAccessibility="no"
              />
            )}
            {child}
          </Fragment>
        ))}
      </SurfaceCard>
    </View>
  );
}

export const TILE_INSET = ROW_PAD + TILE + spacing.md;

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.page}>
      <Text
        style={[textStyles.screenTitle, { color: colors.textPrimary }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.screenTitle}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

export function IconTile({
  icon,
  color,
  badge,
}: {
  icon: IconName;
  color?: string;
  badge?: string;
}) {
  const colors = useTheme();
  return (
    <View
      style={[styles.tile, { backgroundColor: colors.bgSurfaceAlt }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={20} color={color ?? colors.textPrimary} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: badge, borderColor: colors.bgSurface }]} />
      ) : null}
    </View>
  );
}

export interface SettingsRowProps extends Omit<RowProps, 'icon'> {
  icon?: IconName;
  iconBadge?: string;
}

export function SettingsRow({
  icon,
  iconColor,
  iconBadge,
  leading,
  danger,
  style,
  titleLines = 0,
  ...props
}: SettingsRowProps) {
  const colors = useTheme();
  const lead =
    leading ??
    (icon ? (
      <IconTile
        icon={icon}
        color={iconColor ?? (danger ? colors.moneyOut : undefined)}
        badge={iconBadge}
      />
    ) : undefined);
  return (
    <Row
      {...props}
      danger={danger}
      leading={lead}
      titleLines={titleLines}
      last
      style={[styles.row, style]}
    />
  );
}

export function SettingsNote({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();
  return (
    <View style={[styles.note, style]}>
      <Text
        style={[textStyles.caption, { color: colors.textSecondary }]}
        maxFontSizeMultiplier={maxFontScale.caption}
      >
        {children}
      </Text>
    </View>
  );
}

export function PillTabs<K extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();
  return (
    <View
      style={[styles.seg, { backgroundColor: colors.bgSurfaceAlt }, style]}
      accessibilityRole="tablist"
    >
      {options.map((opt) => {
        const on = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.segItem,
              on && { backgroundColor: colors.textPrimary },
              pressed && !on && styles.pressed,
            ]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
              style={[
                textStyles.bodyStrong,
                styles.segText,
                { color: on ? colors.bgPrimary : colors.textSecondary },
              ]}
              maxFontSizeMultiplier={maxFontScale.bodyStrong}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FilterPill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.pill,
        selected
          ? { backgroundColor: colors.textPrimary, borderColor: colors.textPrimary }
          : { backgroundColor: colors.bgSurface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        style={[textStyles.bodyStrong, { color: selected ? colors.bgPrimary : colors.textPrimary }]}
        maxFontSizeMultiplier={maxFontScale.bodyStrong}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Monogram({
  name,
  photo,
  size = 56,
}: {
  name: string;
  photo: string | null;
  size?: number;
}) {
  const colors = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (photo) {
    return <Image source={{ uri: photo }} style={box} accessibilityIgnoresInvertColors />;
  }
  const initials = initialsFromName(name.trim());
  return (
    <View
      style={[styles.monogram, box, { backgroundColor: colors.bgSurfaceAlt }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {initials ? (
        <Text
          style={[
            size >= 56 ? textStyles.sheetTitle : textStyles.subtitle,
            styles.initials,
            { color: colors.textPrimary },
          ]}
          allowFontScaling={false}
        >
          {initials}
        </Text>
      ) : (
        <Icon name="user" size={Math.round(size * 0.42)} color={colors.textSecondary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
    overflow: 'hidden',
  },
  cardPadded: { padding: spacing.md },
  group: { marginTop: spacing.lg },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginHorizontal: spacing.xs,
    marginBottom: spacing.sm,
  },
  headText: {
    ...textStyles.subtitle,
    fontFamily: textStyles.screenTitle.fontFamily,
    flexShrink: 1,
  },
  divider: { height: borderWidth.hairline },
  page: { paddingTop: spacing.xs, gap: spacing.xs },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: borderWidth.strong,
  },
  row: { paddingHorizontal: ROW_PAD, paddingVertical: spacing.sm + 2 },
  note: { marginTop: spacing.md, marginHorizontal: spacing.xs },
  seg: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: spacing.xs,
    minHeight: controlHeight.input,
  },
  segItem: {
    flex: 1,
    minHeight: controlHeight.input - spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  segText: { textAlign: 'center' },
  pill: {
    minHeight: controlHeight.buttonSmall + spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  monogram: { alignItems: 'center', justifyContent: 'center' },
  initials: { textAlign: 'center' },
});
