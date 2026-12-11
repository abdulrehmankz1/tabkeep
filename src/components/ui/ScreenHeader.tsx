import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { safeBack } from '../../lib/navGuard';
import {
  controlHeight,
  maxFontScale,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { IconButton } from './IconButton';

export interface ScreenHeaderProps {
  title?: string;
  variant?: 'tab' | 'stack';
  titleRole?: 'title' | 'sheetTitle' | 'screenTitle';
  onBack?: () => void;
  backIcon?: 'chevronleft' | 'x';
  backLabel?: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ScreenHeader({
  title,
  variant = 'stack',
  titleRole,
  onBack,
  backIcon = 'chevronleft',
  backLabel,
  right,
  style,
}: ScreenHeaderProps) {
  const t = useT();
  const colors = useTheme();
  const tab = variant === 'tab';
  const role = titleRole ?? (tab ? 'screenTitle' : 'title');

  return (
    <View
      style={[
        styles.header,
        tab ? styles.tab : styles.stack,
        style,
      ]}
    >
      {!tab && (
        <IconButton
          icon={backIcon}
          onPress={onBack ?? (() => safeBack())}
          accessibilityLabel={backLabel ?? t(backIcon === 'x' ? 'common.close' : 'common.back')}
        />
      )}
      {title ? (
        <Text
          style={[
            textStyles[role],
            styles.title,
            { color: colors.textPrimary },
          ]}
          numberOfLines={tab ? 1 : 2}
          adjustsFontSizeToFit={tab}
          minimumFontScale={0.75}
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale[role]}
        >
          {title}
        </Text>
      ) : (
        <View style={styles.title} />
      )}
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: controlHeight.header,
    gap: spacing.xs,
  },
  tab: {
    minHeight: 64,
    marginHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    gap: spacing.stackGap,
  },
  stack: { paddingHorizontal: spacing.sm },
  title: { flex: 1 },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
});
