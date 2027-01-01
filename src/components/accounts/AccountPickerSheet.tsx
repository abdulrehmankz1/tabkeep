import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { isUsableAccount } from '../../lib/accountBalance';
import { themedAccountColor } from '../../lib/accountMeta';
import { formatAmount } from '../../lib/money';
import { useAccountBalances } from '../../store/financeSelectors';
import { useAccountsStore } from '../../store/useAccountsStore';
import {
  maxFontScale,
  spacing,
  tabularNums,
  textStyles,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import { Icon, type IconName } from '../icons';
import { BottomSheet } from '../ui/BottomSheet';
import { Card, useCardGutter } from '../ui/Card';
import { IconTile } from '../ui/Row';

export interface AccountPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (accountId: string) => void;
  selectedId?: string;
  excludeId?: string;
  title?: string;
  onAddAccount?: () => void;
  footer?: ReactNode;
}

function PickerRow({
  onPress,
  testID,
  accessibilityLabel,
  selected,
  children,
}: {
  onPress: () => void;
  testID: string;
  accessibilityLabel: string;
  selected?: boolean;
  children: ReactNode;
}) {
  const colors = useTheme();
  const gutter = useCardGutter();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: gutter },
        pressed && { backgroundColor: colors.bgPressed },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function AccountPickerSheet({
  visible,
  onClose,
  onSelect,
  selectedId,
  excludeId,
  title,
  onAddAccount,
  footer,
}: AccountPickerSheetProps) {
  const t = useT();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const accounts = useAccountsStore((s) => s.accounts).filter(
    (a) => isUsableAccount(a) && a.id !== excludeId,
  );
  const balances = useAccountBalances();
  return (
    <BottomSheet
      dismissKeyboard
      visible={visible}
      title={title ?? t('accounts.picker.title')}
      onClose={onClose}
      testID="account-picker-sheet"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Card style={styles.card}>
          {accounts.map((a) => {
            const selected = a.id === selectedId;
            const balance = balances.get(a.id) ?? 0;
            return (
              <PickerRow
                key={a.id}
                onPress={() => onSelect(a.id)}
                testID={`account-option-${a.id}`}
                accessibilityLabel={`${a.name}, ${formatAmount(balance)}`}
                selected={selected}
              >
                <IconTile icon={a.icon as IconName} color={themedAccountColor(a.color, light)} />
                <View style={styles.body}>
                  <Text
                    style={[styles.title, { color: colors.textPrimary }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={maxFontScale.bodyMedium}
                  >
                    {a.name}
                  </Text>
                  {a.isDefault && (
                    <Text
                      style={[styles.caption, { color: colors.textSecondary }]}
                      maxFontSizeMultiplier={maxFontScale.caption}
                    >
                      {t('accounts.default')}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.amount,
                    { color: balance < 0 ? colors.moneyOut : colors.textPrimary },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={maxFontScale.bodyMedium}
                >
                  {formatAmount(balance)}
                </Text>
                <View style={styles.checkSlot}>
                  {selected && <Icon name="check" size={18} color={colors.textPrimary} />}
                </View>
              </PickerRow>
            );
          })}
          {onAddAccount && (
            <PickerRow
              onPress={onAddAccount}
              testID="account-option-add"
              accessibilityLabel={t('accounts.picker.add')}
            >
              <IconTile icon="plus" />
              <Text
                style={[styles.title, styles.body, { color: colors.textPrimary }]}
                numberOfLines={1}
                maxFontSizeMultiplier={maxFontScale.bodyMedium}
              >
                {t('accounts.picker.add')}
              </Text>
            </PickerRow>
          )}
        </Card>
        {footer}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  card: { marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: 60,
    paddingVertical: spacing.sm + 2,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...textStyles.bodyStrong },
  caption: { ...textStyles.caption },
  amount: { ...textStyles.bodyStrong, ...tabularNums },
  checkSlot: { width: 18, alignItems: 'center' },
});
