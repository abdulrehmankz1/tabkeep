import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../../theme';
import { Icon } from '../icons';
import { EntryActionOption } from './entryActions';

interface EntryActionsSheetProps {
  visible: boolean;
  title: string;
  summary: string;
  note?: string;
  options: EntryActionOption[];
  closeLabel: string;
  onClose: () => void;
}

export function EntryActionsSheet({ visible, title, summary, note, options, closeLabel, onClose }: EntryActionsSheetProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.handle} />
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.summary} numberOfLines={2}>
          {summary}
        </Text>
        {!!note && (
          <Text style={styles.note} numberOfLines={2}>
            {note}
          </Text>
        )}
        {options.map((o) => {
          const tone = o.destructive ? colors.moneyOut : colors.textPrimary;
          return (
            <Pressable
              key={o.key}
              style={({ pressed }) => [styles.option, o.destructive && styles.optionDestructive, pressed && styles.pressed]}
              onPress={o.onPress}
              accessibilityRole="button"
              accessibilityLabel={o.title}
              accessibilityHint={o.body}
            >
              <View style={styles.optionIcon}>
                <Icon name={o.icon} size={20} color={tone} />
              </View>
              <View style={styles.optionBody}>
                <Text style={[styles.optionTitle, { color: tone }]} numberOfLines={2}>
                  {o.title}
                </Text>
                <Text style={styles.optionText} numberOfLines={2}>
                  {o.body}
                </Text>
              </View>
              <Icon name="chevronright" size={16} color={colors.textSecondary} />
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
    sheet: {
      backgroundColor: colors.bgElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      gap: spacing.sm,
    },
    handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.sm },
    title: { color: colors.textPrimary, fontSize: 18, fontFamily: fontFamily.bodySemiBold },
    summary: { color: colors.textPrimary, fontSize: 15, lineHeight: 20, fontFamily: fontFamily.bodyMedium },
    note: { color: colors.textSecondary, fontSize: 14, lineHeight: 19, marginBottom: spacing.xs },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 56,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      padding: spacing.sm + 6,
    },
    optionDestructive: { borderWidth: 1, borderColor: colors.moneyOut },
    pressed: { opacity: 0.7 },
    optionIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionBody: { flex: 1, minWidth: 0, gap: 2 },
    optionTitle: { fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    optionText: { color: colors.textSecondary, fontSize: 13 },
  });
