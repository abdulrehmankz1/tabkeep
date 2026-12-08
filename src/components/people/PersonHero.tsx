import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { formatAmount } from '../../lib/money';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { Icon } from '../icons';
import { formatFigure, LedgerAvatar, MarginRule, Money } from './ledger';
import { PersonStats } from './personStats';

interface PersonHeroProps {
  name: string;
  phone?: string;
  balance: number;
  stats: PersonStats;
}

export function PersonHero({ name, phone, balance, stats }: PersonHeroProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const settled = balance === 0;
  const owedToYou = balance > 0;
  const tone = settled ? colors.textTertiary : owedToYou ? colors.moneyIn : colors.moneyOut;
  const toneSoft = settled ? colors.raised : owedToYou ? colors.moneyInSoft : colors.moneyOutSoft;
  const sentence = settled
    ? t('people.hero.allSettled')
    : owedToYou
      ? t('people.hero.owesYou', { name })
      : t('people.hero.youOwe', { name });

  const cells = [
    { key: 'given', label: t('people.hero.given'), value: formatFigure(stats.totalGave), color: colors.moneyOut, mono: true },
    { key: 'received', label: t('people.hero.received'), value: formatFigure(stats.totalReceived), color: colors.moneyIn, mono: true },
    { key: 'entries', label: t('people.hero.entries'), value: String(stats.count), color: colors.textPrimary, mono: true },
    { key: 'last', label: t('people.hero.last'), value: stats.lastActivity ?? '-', color: colors.textPrimary, mono: false },
  ];

  return (
    <View>
      <View style={styles.identity}>
        <LedgerAvatar name={name} size={52} />
        <View style={styles.identityText}>
          <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
            {name}
          </Text>
          {phone ? (
            <Text style={styles.phone} numberOfLines={1}>
              {phone}
            </Text>
          ) : null}
        </View>
      </View>

      <View
        style={styles.card}
        accessible
        accessibilityLabel={
          settled ? t('people.hero.a11ySettled', { name }) : `${sentence} ${formatAmount(Math.abs(balance))}`
        }
      >
        <View style={[styles.pill, { backgroundColor: toneSoft }]}>
          {settled && <Icon name="check" size={13} color={tone} />}
          <Text style={[styles.pillText, { color: tone }]} numberOfLines={1}>
            {sentence}
          </Text>
        </View>
        <Money paisas={balance} size={40} color={tone} align="center" style={styles.amount} />

        <MarginRule vertical={false} style={styles.rule} />

        <View style={styles.statsRow}>
          {cells.map((cell, i) => (
            <View key={cell.key} style={[styles.statCell, i > 0 && styles.statDivider]}>
              <Text
                style={[styles.statValue, { color: cell.color }, !cell.mono && styles.statValueText]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {cell.value}
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                {cell.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    identity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      marginBottom: spacing.md,
    },
    identityText: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
    },
    phone: {
      ...textStyles.meta,
      color: colors.textTertiary,
      marginTop: spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.rule,
      paddingTop: spacing.md + 4,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      overflow: 'hidden',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      maxWidth: '100%',
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs + 1,
    },
    pillText: {
      ...textStyles.label,
      fontSize: 13,
    },
    amount: {
      marginTop: spacing.sm + 2,
      maxWidth: '100%',
    },
    rule: {
      marginTop: spacing.md + 4,
      marginHorizontal: -spacing.md,
    },
    statsRow: {
      flexDirection: 'row',
      alignSelf: 'stretch',
      marginHorizontal: -spacing.md,
      backgroundColor: colors.raised,
    },
    statCell: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: spacing.sm + 4,
      paddingHorizontal: spacing.xs,
    },
    statDivider: {
      borderLeftWidth: 1,
      borderLeftColor: colors.rule,
    },
    statValue: {
      ...textStyles.numeric,
      fontSize: 14.5,
    },
    statValueText: {
      fontFamily: fontFamily.bodySemiBold,
    },
    statLabel: {
      ...textStyles.label,
      fontSize: 13,
      color: colors.textTertiary,
      marginTop: 3,
    },
  });
