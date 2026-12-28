import { forwardRef, ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardTypeOptions,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useT } from '../../i18n';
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
import { EnterView } from '../motion/EnterView';
import { useAnimatedTarget } from '../motion/nativeMotion';
import { motionDuration } from '../motion/tokens';
import { useShake } from '../motion/useShake';
import { IconButton } from './IconButton';

const TONE_FOCUS = 0;
const TONE_IDLE = 1;
const TONE_ERROR = 2;

export type FieldKind =
  'text' | 'name' | 'email' | 'password' | 'phone' | 'amount' | 'search' | 'note';

export const FIELD_MAX_LENGTH: Record<FieldKind, number> = {
  text: 100,
  name: 40,
  email: 254,
  password: 128,
  phone: 20,
  amount: 15,
  search: 60,
  note: 120,
};

const SINGLE_LINE: FieldKind[] = ['text', 'name', 'email', 'password', 'phone', 'amount', 'search'];

interface KindDefaults {
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  autoCorrect?: boolean;
}

export function fieldDefaults(kind: FieldKind): KindDefaults {
  switch (kind) {
    case 'email':
      return {
        keyboardType: 'email-address',
        autoCapitalize: 'none',
        autoComplete: 'email',
        textContentType: 'emailAddress',
        autoCorrect: false,
      };
    case 'password':
      return {
        autoCapitalize: 'none',
        autoComplete: 'password',
        textContentType: 'password',
        autoCorrect: false,
      };
    case 'name':
      return { autoCapitalize: 'words', autoComplete: 'name', textContentType: 'name' };
    case 'phone':
      return {
        keyboardType: 'phone-pad',
        autoComplete: 'tel',
        textContentType: 'telephoneNumber',
        autoCorrect: false,
      };
    case 'amount':
      return { keyboardType: 'decimal-pad', autoCorrect: false };
    case 'search':
      return { autoCapitalize: 'none', autoCorrect: false };
    default:
      return { autoCapitalize: 'sentences' };
  }
}

export function isSingleLine(kind: FieldKind): boolean {
  return SINGLE_LINE.includes(kind);
}

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'multiline'> {
  kind?: FieldKind;
  label?: string;
  icon?: IconName;
  trailing?: ReactNode;
  error?: string;
  multiline?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
}

export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  {
    kind = 'text',
    label,
    icon,
    trailing,
    error,
    multiline,
    containerStyle,
    labelStyle,
    onFocus,
    onBlur,
    maxLength,
    secureTextEntry,
    ...rest
  },
  ref,
) {
  const t = useT();
  const colors = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const password = kind === 'password';
  const single = isSingleLine(kind) || !multiline;
  const search = kind === 'search';
  const height = search ? controlHeight.search : controlHeight.input;
  const reduceMotion = useReducedMotion();
  const tone = useAnimatedTarget(
    error ? TONE_ERROR : focused ? TONE_FOCUS : TONE_IDLE,
    motionDuration.fast,
    reduceMotion,
    false,
  );
  const { style: shakeStyle, shake } = useShake();
  const lastError = useRef(error);
  useEffect(() => {
    if (error && error !== lastError.current) shake();
    lastError.current = error;
  }, [error, shake]);
  const { border, textPrimary, moneyOut } = colors;
  const outline = {
    borderColor: tone.interpolate({
      inputRange: [TONE_FOCUS, TONE_IDLE, TONE_ERROR],
      outputRange: [textPrimary, border, moneyOut],
    }),
  };

  return (
    <View style={[styles.wrap, containerStyle]}>
      {!!label && (
        <Text
          style={[styles.label, { color: colors.textSecondary }, labelStyle]}
          maxFontSizeMultiplier={maxFontScale.label}
        >
          {label}
        </Text>
      )}
      <Animated.View style={shakeStyle}>
      <Animated.View
        style={[
          styles.field,
          search && styles.search,
          !single && styles.fieldMultiline,
          {
            minHeight: height,
            backgroundColor: colors.bgSurface,
            borderColor: error ? colors.moneyOut : focused ? colors.textPrimary : colors.border,
          },
          !reduceMotion && outline,
        ]}
      >
        {!!icon && (
          <View style={!single && styles.leadingIcon}>
            <Icon name={icon} size={20} color={colors.textTertiary} />
          </View>
        )}
        <TextInput
          ref={ref}
          {...fieldDefaults(kind)}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.textPrimary}
          {...rest}
          accessibilityLabel={rest.accessibilityLabel ?? label ?? rest.placeholder}
          maxLength={maxLength ?? FIELD_MAX_LENGTH[kind]}
          multiline={!single}
          numberOfLines={single ? 1 : undefined}
          secureTextEntry={password ? !revealed : secureTextEntry}
          maxFontSizeMultiplier={maxFontScale.input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: colors.textPrimary }, !single && styles.multiline]}
        />
        {password ? (
          <IconButton
            icon={revealed ? 'eyeOff' : 'eye'}
            iconSize={20}
            color={colors.textTertiary}
            onPress={() => setRevealed((v) => !v)}
            accessibilityLabel={t(revealed ? 'common.password.hide' : 'common.password.show')}
            style={styles.trailingButton}
          />
        ) : (
          trailing
        )}
      </Animated.View>
      </Animated.View>
      {!!error && (
        <EnterView
          style={styles.errorRow}
          accessibilityLiveRegion="polite"
          enabled={!reduceMotion}
          duration={motionDuration.fast}
        >
          <Icon name="warntri" size={16} color={colors.moneyOut} />
          <Text
            style={[styles.error, { color: colors.moneyOut }]}
            maxFontSizeMultiplier={maxFontScale.caption}
          >
            {error}
          </Text>
        </EnterView>
      )}
    </View>
  );
});

export interface SearchFieldProps extends Omit<
  TextFieldProps,
  'kind' | 'icon' | 'trailing' | 'value' | 'onChangeText'
> {
  value: string;
  onChangeText: (text: string) => void;
}

export function SearchField({ value, onChangeText, ...rest }: SearchFieldProps) {
  const t = useT();
  const colors = useTheme();
  return (
    <TextField
      kind="search"
      icon="search"
      returnKeyType="search"
      value={value}
      onChangeText={onChangeText}
      trailing={
        value ? (
          <IconButton
            icon="x"
            iconSize={18}
            color={colors.textTertiary}
            onPress={() => onChangeText('')}
            accessibilityLabel={t('common.clear')}
            style={styles.trailingButton}
          />
        ) : null
      }
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs + 2 },
  label: { ...textStyles.label },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.input,
    borderWidth: borderWidth.strong,
  },
  search: { borderRadius: radius.pill },
  fieldMultiline: { alignItems: 'flex-start', paddingTop: spacing.xs },
  input: {
    ...textStyles.input,
    flex: 1,
    minHeight: 48,
    paddingVertical: spacing.sm,
    paddingHorizontal: 0,
  },
  multiline: { textAlignVertical: 'top', minHeight: 88 },
  trailingButton: { marginLeft: -spacing.sm, marginRight: -spacing.stackGap },
  leadingIcon: { marginTop: spacing.stackGap + 2 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  error: { ...textStyles.caption, flexShrink: 1 },
});
