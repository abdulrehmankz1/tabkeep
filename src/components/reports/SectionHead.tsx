import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { minTouchTarget, spacing } from '../../theme';
import { AppText } from '../ui';

export interface SectionHeadProps {
  title: string;
  linkLabel?: string;
  onLink?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHead({ title, linkLabel, onLink, style }: SectionHeadProps) {
  return (
    <View style={[styles.row, style]}>
      <AppText variant="subtitle" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {linkLabel && onLink ? (
        <Pressable
          onPress={onLink}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={linkLabel}
        >
          <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant="label" tone="secondary" style={styles.underline}>
            {linkLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.md,
    minHeight: minTouchTarget,
    marginTop: spacing.md,
    marginHorizontal: spacing.xs,
  },
  title: { flexShrink: 1 },
  link: { minHeight: minTouchTarget, minWidth: minTouchTarget, justifyContent: 'center', alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
  underline: { textDecorationLine: 'underline' },
});

export { styles as reportsSectionHeadStyles };
