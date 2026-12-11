import { forwardRef, useState } from 'react';
import { StyleProp, StyleSheet, TextInput, View, ViewStyle } from 'react-native';
import { NOTE_MAX_LENGTH } from '../../lib/noteInput';
import { borderWidth, controlHeight, maxFontScale, radius, spacing, textStyles, useTheme } from '../../theme';
import { Icon } from '../icons';
import { AppText } from '../ui/AppText';

interface NoteFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  onFocus: () => void;
  onBlur: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export const NoteField = forwardRef<TextInput, NoteFieldProps>(function NoteField(
  { value, onChangeText, placeholder, accessibilityLabel, onFocus, onBlur, label, style },
  ref,
) {
  const colors = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, style]}>
      {!!label && (
        <AppText variant="label" tone="secondary">
          {label}
        </AppText>
      )}
      <View
        style={[
          styles.field,
          { backgroundColor: colors.bgSurface, borderColor: focused ? colors.textPrimary : colors.border },
        ]}
      >
        <Icon name="edit" size={18} color={colors.textSecondary} />
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.textSecondary}
          cursorColor={colors.textPrimary}
          accessibilityLabel={accessibilityLabel}
          autoCapitalize="sentences"
          maxLength={NOTE_MAX_LENGTH}
          multiline={false}
          numberOfLines={1}
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          maxFontSizeMultiplier={maxFontScale.input}
          onFocus={() => {
            setFocused(true);
            onFocus();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur();
          }}
          style={[styles.input, { color: colors.textPrimary }]}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  field: {
    minHeight: controlHeight.input,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.input,
    borderWidth: borderWidth.strong,
  },
  input: {
    ...textStyles.input,
    flex: 1,
    minHeight: controlHeight.input,
    paddingVertical: spacing.sm,
    paddingHorizontal: 0,
  },
});
