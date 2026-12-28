import { forwardRef, ReactNode, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated as RNAnimated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import {
  borderWidth,
  controlHeight,
  maxFontScale,
  minTouchTarget,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { EnterView } from '../motion/EnterView';
import { useShake } from '../motion/useShake';
import { PressableScale } from '../motion/PressableScale';
import { animateTo, settleTo } from '../motion/nativeMotion';
import { motionDuration } from '../motion/tokens';
import { Card } from '../ui/Card';
import { FIELD_MAX_LENGTH, FieldKind, fieldDefaults } from '../ui/TextField';

export const GUTTER = spacing.screen;

export function SurfaceCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card divided={false} style={[styles.card, style]}>
      {children}
    </Card>
  );
}

export function RowDivider({ first }: { first?: boolean }) {
  const colors = useTheme();
  if (first) return null;
  return <View style={[styles.divider, { backgroundColor: colors.borderSoft }]} />;
}

export function PageTitle({ title, right }: { title: string; right?: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.pageTitle}>
      <Text
        style={[textStyles.screenTitle, styles.shrink, { color: colors.textPrimary }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.screenTitle}
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

export function SectionHead({ title, right }: { title: string; right?: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.sectionHead}>
      <Text
        style={[textStyles.subtitle, styles.shrink, { color: colors.textPrimary }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.subtitle}
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

export interface PillButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  iconColor?: string;
  variant?: 'ink' | 'outline' | 'lime';
  size?: 'md' | 'sm';
  flex?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function PillButton({
  label,
  onPress,
  icon,
  iconColor,
  variant = 'outline',
  size = 'md',
  flex,
  disabled,
  accessibilityLabel,
  style,
}: PillButtonProps) {
  const colors = useTheme();
  const bg =
    variant === 'ink' ? colors.textPrimary : variant === 'lime' ? colors.accent : colors.bgSurface;
  const fg = disabled
    ? colors.textTertiary
    : variant === 'ink'
      ? colors.bgPrimary
      : variant === 'lime'
        ? colors.onAccent
        : colors.textPrimary;
  const small = size === 'sm';
  return (
    <PressableScale
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        styles.pill,
        { minHeight: small ? minTouchTarget : 56, backgroundColor: bg },
        variant === 'outline' && { borderWidth: borderWidth.strong, borderColor: colors.border },
        small && styles.pillSmall,
        flex && styles.flex,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={20} color={disabled ? fg : (iconColor ?? fg)} /> : null}
      <Text
        style={[small ? textStyles.bodyStrong : textStyles.button, styles.pillLabel, { color: fg }]}
        maxFontSizeMultiplier={maxFontScale.button}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export interface PillSegmentOption<K extends string> {
  key: K;
  label: string;
  count?: number;
}

export function PillSegments<K extends string>({
  options,
  value,
  onChange,
}: {
  options: PillSegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const segWidth = width > 0 ? (width - spacing.xs * 2) / Math.max(1, options.length) : 0;
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const [x] = useState(() => new RNAnimated.Value(0));
  const placedWidth = useRef(0);
  useEffect(() => {
    if (segWidth <= 0) return;
    const target = index * segWidth;
    if (reduceMotion || placedWidth.current !== segWidth) {
      placedWidth.current = segWidth;
      settleTo(x, target);
      return;
    }
    return animateTo(x, target, { duration: motionDuration.base });
  }, [index, segWidth, reduceMotion, x]);
  const slide = { transform: [{ translateX: x }] };
  const sliding = segWidth > 0;
  return (
    <View
      style={[styles.seg, { backgroundColor: colors.bgSurfaceAlt }]}
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {sliding && (
        <RNAnimated.View
          pointerEvents="none"
          style={[
            styles.segIndicator,
            { width: segWidth, backgroundColor: colors.textPrimary },
            slide,
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.key === value;
        const text = o.count === undefined ? o.label : `${o.label} ${o.count}`;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(o.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={text}
            style={[styles.segItem, on && !sliding && { backgroundColor: colors.textPrimary }]}
          >
            <Text
              style={[
                on ? textStyles.bodyStrong : textStyles.bodyMedium,
                styles.segText,
                { color: on ? colors.bgPrimary : colors.textSecondary },
              ]}
              maxFontSizeMultiplier={maxFontScale.bodyStrong}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {text}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PillSearch({
  value,
  onChangeText,
  placeholder,
  onFocus,
  onBlur,
  ...rest
}: Omit<TextInputProps, 'style'> & { value: string; onChangeText: (v: string) => void }) {
  const t = useT();
  const colors = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.search,
        {
          backgroundColor: colors.bgSurface,
          borderColor: focused ? colors.textPrimary : colors.border,
        },
      ]}
    >
      <Icon name="search" size={20} color={colors.textTertiary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        selectionColor={colors.textPrimary}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={placeholder}
        maxLength={FIELD_MAX_LENGTH.search}
        maxFontSizeMultiplier={maxFontScale.input}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[textStyles.input, styles.searchInput, { color: colors.textPrimary }]}
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={t('common.clear')}
          style={styles.clear}
        >
          <Icon name="x" size={18} color={colors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function RoundAction({
  icon,
  accessibilityLabel,
  onPress,
  size = 52,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  size?: number;
}) {
  const colors = useTheme();
  return (
    <PressableScale
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      scaleTo={0.92}
      style={[
        styles.round,
        {
          width: size,
          height: size,
          minHeight: size,
          borderColor: colors.textSecondary,
          backgroundColor: colors.bgSurface,
        },
      ]}
    >
      <Icon name={icon} size={24} color={colors.textPrimary} />
    </PressableScale>
  );
}

export interface FormFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  kind?: FieldKind;
  error?: string;
  errorAttempt?: number;
}

export const FormField = forwardRef<TextInput, FormFieldProps>(function FormField(
  { label, kind = 'text', maxLength, onFocus, onBlur, error, errorAttempt = 0, ...rest },
  ref,
) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const { style: shakeStyle, shake } = useShake();
  const lastError = useRef(error);
  const lastAttempt = useRef(errorAttempt);
  useEffect(() => {
    const changed = error !== lastError.current;
    if (error && (changed || errorAttempt !== lastAttempt.current)) {
      haptics.warning();
      shake();
      if (changed) AccessibilityInfo.announceForAccessibility(error);
    }
    lastError.current = error;
    lastAttempt.current = errorAttempt;
  }, [error, errorAttempt, shake]);
  return (
    <View style={styles.field}>
      <Text
        style={[textStyles.label, { color: colors.textSecondary }]}
        maxFontSizeMultiplier={maxFontScale.label}
      >
        {label}
      </Text>
      <RNAnimated.View style={shakeStyle}>
        <TextInput
          ref={ref}
          {...fieldDefaults(kind)}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.textPrimary}
          accessibilityLabel={label}
          {...rest}
          maxLength={maxLength ?? FIELD_MAX_LENGTH[kind]}
          maxFontSizeMultiplier={maxFontScale.input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            textStyles.input,
            styles.fieldInput,
            {
              color: colors.textPrimary,
              backgroundColor: colors.bgSurface,
              borderColor: error ? colors.moneyOut : focused ? colors.textPrimary : colors.border,
            },
          ]}
        />
      </RNAnimated.View>
      {!!error && (
        <EnterView
          style={styles.fieldError}
          enabled={!reduceMotion}
          duration={motionDuration.fast}
        >
          <Icon name="warntri" size={16} color={colors.moneyOut} />
          <Text
            style={[textStyles.caption, styles.fieldErrorText, { color: colors.moneyOut }]}
            maxFontSizeMultiplier={maxFontScale.caption}
          >
            {error}
          </Text>
        </EnterView>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: borderWidth.hairline, overflow: 'hidden' },
  divider: { height: borderWidth.hairline },
  shrink: { flexShrink: 1 },
  flex: { flex: 1 },
  pageTitle: {
    minHeight: controlHeight.header + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: spacing.stackGap,
    rowGap: spacing.xs,
    paddingTop: spacing.sm,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: spacing.stackGap,
    minHeight: 40,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  pill: {
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  pillSmall: { paddingHorizontal: spacing.md },
  pillLabel: { textAlign: 'center', flexShrink: 1 },
  seg: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: spacing.xs,
    minHeight: controlHeight.input,
  },
  segItem: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  segText: { textAlign: 'center' },
  segIndicator: {
    position: 'absolute',
    top: spacing.xs,
    bottom: spacing.xs,
    left: spacing.xs,
    borderRadius: radius.pill,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    minHeight: controlHeight.input,
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    paddingLeft: spacing.md + 2,
    paddingRight: spacing.xs,
  },
  searchInput: { flex: 1, minHeight: 48, paddingVertical: spacing.sm },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  field: { gap: spacing.xs + 2 },
  fieldError: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  fieldErrorText: { flexShrink: 1 },
  fieldInput: {
    minHeight: controlHeight.input,
    borderRadius: radius.input,
    borderWidth: borderWidth.strong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  round: {
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export { styles as peopleKitStyles };
