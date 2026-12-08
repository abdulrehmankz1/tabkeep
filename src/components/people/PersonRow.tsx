import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { haptics } from '../../lib/haptics';
import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { fontFamily, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import type { ShareInfo } from '../../lib/shareLink';
import { ViewingBadge } from './ViewingBadge';
import { LedgerAvatar, MarginRule, Money } from './ledger';
import { PressableScale } from './PressableScale';

interface PersonRowProps {
  name: string;
  balance: number;
  lastActivity: string | null;
  last?: boolean;
  liveShare?: ShareInfo;
  onPress: () => void;
  onLongPress: () => void;
}

export function PersonRow({ name, balance, lastActivity, last, liveShare, onPress, onLongPress }: PersonRowProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const settled = balance === 0;
  const owedToYou = balance > 0;
  const tone = settled ? colors.textTertiary : owedToYou ? colors.moneyIn : colors.moneyOut;
  const caption = settled ? t('people.row.settled') : owedToYou ? t('people.row.owesYou') : t('people.row.youOwe');

  return (
    <PressableScale
      scaleTo={0.985}
      style={[styles.row, !last && styles.ruled]}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      onLongPress={() => {
        haptics.select();
        onLongPress();
      }}
      accessibilityLabel={
        settled
          ? t('people.row.a11ySettled', { name })
          : t(owedToYou ? 'people.row.a11yOwesYou' : 'people.row.a11yYouOwe', {
              name,
              amount: formatAmount(Math.abs(balance)),
            })
      }
      accessibilityHint={t('people.row.hint')}
    >
      <LedgerAvatar name={name} size={40} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {lastActivity ? t('people.row.lastActivity', { when: lastActivity }) : t('people.row.noActivity')}
        </Text>
        <ViewingBadge share={liveShare} name={name} compact />
      </View>
      <MarginRule />
      <View style={styles.amountCol}>
        <Money paisas={balance} size={15} color={tone} weight="medium" align="right" />
        <Text style={[styles.caption, { color: tone }]} numberOfLines={2}>
          {caption}
        </Text>
      </View>
    </PressableScale>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 60,
      backgroundColor: colors.surface,
    },
    ruled: {
      borderBottomWidth: StyleSheet.hairlineWidth * 2,
      borderBottomColor: colors.ruleSoft,
    },
    body: {
      flex: 1,
      minWidth: 0,
      paddingVertical: spacing.sm,
    },
    name: {
      ...textStyles.listItem,
      color: colors.textPrimary,
    },
    meta: {
      ...textStyles.caption,
      color: colors.textTertiary,
      marginTop: 1,
    },
    amountCol: {
      width: 116,
      marginLeft: -spacing.xs,
      alignItems: 'flex-end',
      justifyContent: 'center',
      paddingVertical: spacing.sm,
    },
    caption: {
      fontSize: 13,
      fontFamily: fontFamily.bodyMedium,
      textAlign: 'right',
      marginTop: 1,
    },
  });
