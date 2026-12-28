import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import type { AccountItem } from '../../lib/accountBalance';
import { themedAccountColor } from '../../lib/accountMeta';
import { formatAmount } from '../../lib/money';
import {
  controlHeight,
  maxFontScale,
  radius,
  spacing,
  tabularNums,
  textStyles,
  ThemeColors,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import type { IconName } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { useCardGutter } from '../ui/Card';
import { IconTile } from '../ui/Row';

export function balanceColor(balance: number, colors: ThemeColors): string {
  if (balance < 0) return colors.moneyOut;
  if (balance === 0) return colors.textSecondary;
  return colors.textPrimary;
}

export function DefaultPill({ testID }: { testID?: string }) {
  const t = useT();
  const colors = useTheme();
  return (
    <View testID={testID} style={[styles.pill, { backgroundColor: colors.accentSoft }]}>
      <Text
        style={[styles.pillText, { color: colors.textPrimary }]}
        numberOfLines={1}
        maxFontSizeMultiplier={maxFontScale.meta}
      >
        {t('accounts.default')}
      </Text>
    </View>
  );
}

export interface AccountRowProps {
  account: AccountItem;
  balance: number;
  onPress: () => void;
}

export function AccountRow({ account, balance, onPress }: AccountRowProps) {
  const t = useT();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const gutter = useCardGutter();
  const kind = t(`accounts.kind.${account.kind}`);
  const amount = formatAmount(balance);
  const a11y = t(account.isDefault ? 'accounts.list.rowDefaultA11y' : 'accounts.list.rowA11y', {
    name: account.name,
    kind,
    amount,
  });
  return (
    <PressableScale
      scaleTo={1}
      underlayColor={colors.bgPressed}
      onPress={onPress}
      testID={`account-row-${account.id}`}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={[styles.row, { paddingHorizontal: gutter }, account.archived && styles.archived]}
    >
      <IconTile icon={account.icon as IconName} color={themedAccountColor(account.color, light)} />
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text
            style={[styles.title, { color: colors.textPrimary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.listItem}
          >
            {account.name}
          </Text>
          {account.isDefault && <DefaultPill testID={`account-default-${account.id}`} />}
        </View>
        <Text
          style={[styles.meta, { color: colors.textTertiary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.meta}
        >
          {kind}
        </Text>
      </View>
      <Text
        testID={`account-balance-${account.id}`}
        style={[styles.amount, { color: balanceColor(balance, colors) }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={maxFontScale.numeric}
      >
        {amount}
      </Text>
    </PressableScale>
  );
}

export const accountRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: controlHeight.rowWithMeta,
    paddingVertical: spacing.sm,
  },
  archived: { opacity: 0.6 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  title: { ...textStyles.listItem, flexShrink: 1 },
  meta: { ...textStyles.meta },
  amount: {
    ...textStyles.numeric,
    ...tabularNums,
    flexShrink: 0,
    maxWidth: '45%',
    textAlign: 'right',
  },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  pillText: { ...textStyles.meta },
});

const styles = accountRowStyles;
