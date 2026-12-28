import { forwardRef, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MockPerson, PersonEntry } from '../../data/mockPeople';
import { useLanguage, useT } from '../../i18n';
import { calculateBalance } from '../../lib/balance';
import { formatAmount } from '../../lib/money';
import { borderWidth, fontFamily, lightColors, radius, textStyles } from '../../theme';
import { labelForIsoDate } from './personStats';

export const SHARE_CARD_WIDTH = 360;
const MAX_ENTRIES = 8;

const PALETTE = {
  paper: lightColors.paper,
  surface: lightColors.bgSurface,
  soft: lightColors.borderSoft,
  inSoft: lightColors.moneyInSoft,
  outSoft: lightColors.moneyOutSoft,
  ink: lightColors.textPrimary,
  muted: lightColors.textTertiary,
  rule: lightColors.border,
  moneyIn: lightColors.moneyIn,
  moneyOut: lightColors.moneyOut,
};

type MaybeDeleted = PersonEntry & { deletedAt?: number | null };

interface PersonShareCardProps {
  person: MockPerson;
  todayKey: string;
  ownerName?: string;
  message?: string;
}

export const PersonShareCard = forwardRef<View, PersonShareCardProps>(function PersonShareCard(
  { person, todayKey, ownerName, message },
  ref,
) {
  const t = useT();
  const language = useLanguage();

  const { active, balance, totalGave, totalReceived } = useMemo(() => {
    const list = person.entries.filter((e) => !(e as MaybeDeleted).deletedAt);
    return {
      active: [...list].sort((a, b) => b.occurredAt - a.occurredAt),
      balance: calculateBalance(list),
      totalGave: list.filter((e) => e.direction === 'gave').reduce((s, e) => s + e.amount, 0),
      totalReceived: list
        .filter((e) => e.direction === 'received')
        .reduce((s, e) => s + e.amount, 0),
    };
  }, [person.entries]);

  const settled = balance === 0;
  const owedToYou = balance > 0;
  const tone = settled ? PALETTE.ink : owedToYou ? PALETTE.moneyIn : PALETTE.moneyOut;
  const caption = settled
    ? t('people.share.settled')
    : owedToYou
      ? t('people.share.hasToPay', { name: person.name })
      : t('people.share.toReceive', { name: person.name });
  const shown = active.slice(0, MAX_ENTRIES);

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.brandRow}>
        <Text allowFontScaling={false} style={styles.brand}>
          TabKeep
        </Text>
        <Text allowFontScaling={false} style={styles.brandSub}>
          {t('people.share.statement')}
        </Text>
      </View>

      <Text allowFontScaling={false} style={styles.name}>
        {person.name}
      </Text>
      {!!ownerName && (
        <Text allowFontScaling={false} style={styles.caption}>
          {t('people.share.accountWith', { name: ownerName })}
        </Text>
      )}
      {!!message && (
        <Text allowFontScaling={false} style={styles.message}>
          {message}
        </Text>
      )}

      <View
        style={[
          styles.balanceBox,
          settled
            ? { backgroundColor: PALETTE.surface, borderColor: PALETTE.soft }
            : { backgroundColor: owedToYou ? PALETTE.inSoft : PALETTE.outSoft, borderColor: tone },
        ]}
      >
        <Text allowFontScaling={false} style={styles.caption}>
          {caption}
        </Text>
        <Text allowFontScaling={false} style={[styles.balance, { color: tone }]}>
          {formatAmount(Math.abs(balance))}
        </Text>
      </View>

      <View style={styles.totals}>
        <View style={styles.totalCell}>
          <Text allowFontScaling={false} style={styles.caption}>
            {t('people.share.given', { name: person.name })}
          </Text>
          <Text allowFontScaling={false} style={[styles.totalValue, { color: PALETTE.moneyOut }]}>
            {formatAmount(totalGave)}
          </Text>
        </View>
        <View style={[styles.totalCell, styles.totalCellLast]}>
          <Text allowFontScaling={false} style={styles.caption}>
            {t('people.share.received', { name: person.name })}
          </Text>
          <Text allowFontScaling={false} style={[styles.totalValue, { color: PALETTE.moneyIn }]}>
            {formatAmount(totalReceived)}
          </Text>
        </View>
      </View>

      <Text allowFontScaling={false} style={styles.section}>
        {t('people.share.recent')}
      </Text>
      <View style={styles.entries}>
        {shown.map((entry, i) => {
          const gave = entry.direction === 'gave';
          return (
            <View key={entry.id} style={[styles.entryRow, i > 0 && styles.entryDivider]}>
              <View style={styles.entryMain}>
                <Text allowFontScaling={false} style={styles.entryNote}>
                  {entry.note?.trim() || t(gave ? 'people.share.given' : 'people.share.received', { name: person.name })}
                </Text>
                <Text allowFontScaling={false} style={styles.entryDate}>
                  {labelForIsoDate(entry.date, todayKey, language)}
                </Text>
              </View>
              <Text
                allowFontScaling={false}
                style={[styles.entryAmount, { color: gave ? PALETTE.moneyOut : PALETTE.moneyIn }]}
              >
                {formatAmount(entry.amount)}
              </Text>
            </View>
          );
        })}
      </View>
      {active.length > shown.length && (
        <Text allowFontScaling={false} style={styles.more}>
          {t('people.share.more', { count: active.length - shown.length })}
        </Text>
      )}

      <Text allowFontScaling={false} style={styles.footer}>
        {t('people.share.footer')}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_WIDTH,
    backgroundColor: PALETTE.paper,
    padding: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  brand: { ...textStyles.title, color: PALETTE.ink },
  brandSub: { ...textStyles.label, color: PALETTE.muted, flexShrink: 1, textAlign: 'right' },
  name: { ...textStyles.screenTitle, color: PALETTE.ink },
  balanceBox: {
    marginTop: 14,
    padding: 16,
    borderRadius: radius.card,
    borderWidth: borderWidth.strong,
  },
  message: { ...textStyles.body, color: PALETTE.ink, marginTop: 12 },
  caption: { ...textStyles.label, color: PALETTE.muted },
  balance: { ...textStyles.display, marginTop: 4, fontVariant: ['tabular-nums', 'lining-nums'] },
  totals: {
    flexDirection: 'row',
    marginTop: 12,
    backgroundColor: PALETTE.surface,
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
    borderColor: PALETTE.soft,
    paddingHorizontal: 16,
  },
  totalCell: {
    flex: 1,
    paddingVertical: 14,
  },
  totalCellLast: { borderLeftWidth: 1, borderLeftColor: PALETTE.soft, paddingLeft: 16 },
  totalValue: { ...textStyles.numericMedium, marginTop: 4 },
  section: {
    marginTop: 22,
    marginBottom: 8,
    ...textStyles.subtitle,
    color: PALETTE.ink,
  },
  entries: {
    backgroundColor: PALETTE.surface,
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
    borderColor: PALETTE.soft,
    paddingHorizontal: 16,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  entryDivider: { borderTopWidth: 1, borderTopColor: PALETTE.soft },
  entryMain: { flex: 1 },
  entryNote: { ...textStyles.bodyStrong, color: PALETTE.ink },
  entryDate: { ...textStyles.meta, color: PALETTE.muted, marginTop: 2 },
  entryAmount: { ...textStyles.numeric, fontFamily: fontFamily.bodyBold },
  more: { ...textStyles.meta, color: PALETTE.muted, marginTop: 10 },
  footer: { ...textStyles.meta, marginTop: 20, color: PALETTE.muted, textAlign: 'center' },
});
