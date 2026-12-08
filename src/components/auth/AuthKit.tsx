import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  borderWidth,
  fontFamily,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../../theme';
import { useT } from '../../i18n';
import { Icon } from '../icons';
import { DoubleRule } from '../ledger/LedgerList';
import { BrandMark } from '../Wordmark';

interface AuthShellProps {
  title: string;
  subtitle: string;
  showBrand?: boolean;
  header?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  showBrand = true,
  header,
  children,
  footer,
}: AuthShellProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {header}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {showBrand && (
            <View
              style={styles.brand}
              accessible
              accessibilityRole="image"
              accessibilityLabel="TabKeep"
            >
              <BrandMark size={56} />
              <Text style={styles.brandName}>TabKeep</Text>
            </View>
          )}
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          <View style={styles.rule}>
            <DoubleRule />
          </View>
          <View style={styles.form}>{children}</View>
          {footer}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthField({ label, style, ...props }: TextInputProps & { label: string }) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const isSecret = !!props.secureTextEntry;

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          {...props}
          secureTextEntry={isSecret && !revealed}
          accessibilityLabel={label}
          placeholderTextColor={colors.textTertiary}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[
            styles.input,
            focused && styles.inputFocused,
            isSecret && styles.inputWithToggle,
            style,
          ]}
        />
        {isSecret && (
          <Pressable
            onPress={() => setRevealed((v) => !v)}
            hitSlop={8}
            style={styles.toggle}
            accessibilityRole="button"
            accessibilityLabel={revealed ? t('auth.password.hide') : t('auth.password.show')}
          >
            <Icon name={revealed ? 'eyeOff' : 'eye'} size={22} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function AuthError({ message }: { message: string | null }) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (!message) return null;
  return (
    <View style={styles.errorBox} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    flex: {
      flex: 1,
    },
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.lg,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md - spacing.xs,
      marginBottom: spacing.xl,
    },
    brandName: {
      color: colors.textPrimary,
      fontSize: 22,
      fontFamily: fontFamily.headingBold,
      letterSpacing: -0.3,
    },
    title: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
    },
    subtitle: {
      ...textStyles.body,
      color: colors.textSecondary,
      marginTop: spacing.sm,
    },
    rule: {
      marginTop: spacing.lg,
      marginBottom: spacing.lg,
    },
    form: {
      gap: spacing.md + spacing.xs,
    },
    field: {
      gap: spacing.sm,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginLeft: spacing.sm,
    },
    input: {
      minHeight: 58,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      color: colors.textPrimary,
      fontSize: 17,
      fontFamily: fontFamily.body,
      paddingHorizontal: spacing.md + spacing.xs,
      paddingVertical: spacing.md - spacing.xs,
    },
    inputWithToggle: {
      paddingRight: 56,
    },
    toggle: {
      position: 'absolute',
      right: 0,
      top: 0,
      bottom: 0,
      width: 52,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inputFocused: {
      borderColor: colors.brand,
      backgroundColor: colors.brandSoft,
    },
    errorBox: {
      backgroundColor: colors.moneyOutSoft,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md - spacing.xs,
      paddingVertical: spacing.sm + 2,
    },
    errorText: {
      ...textStyles.body,
      fontSize: 14.5,
      lineHeight: 19,
      color: colors.moneyOut,
    },
  });
