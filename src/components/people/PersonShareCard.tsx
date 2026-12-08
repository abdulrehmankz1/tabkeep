import { forwardRef, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MockPerson, PersonEntry } from '../../data/mockPeople';
import { useLanguage, useT } from '../../i18n';
import { calculateBalance } from '../../lib/balance';
import { formatAmount } from '../../lib/money';
import { fontFamily } from '../../theme';
import { labelForIsoDate } from './personStats';

export const SHARE_CARD_WIDTH = 360;
const MAX_ENTRIES = 8;

const PALETTE = {
  paper: '#FFFFFF',
  ink: '#1A1A22',
  muted: '#6B6B7B',
  rule: '#E6E6EE',
  tint: '#F8F8FC',
  brand: '#5B4BD8',
  moneyIn: '#1B7F4B',
  moneyOut: '#C23B3B',
};

type MaybeDeleted = PersonEntry & { deletedAt?: number | null };

interface PersonShareCardProps {
  person: MockPerson;
  todayKey: string;
}

export const PersonShareCard = forwardRef<View, PersonShareCardProps>(function PersonShareCard(
  { person, todayKey },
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
      totalReceived: list.filter((e) => e.direction === 'received').reduce((s, e) => s + e.amount, 0),
    };
  }, [person.entries]);

  const settled = balance === 0;
  const owedToYou = balance > 0;
  const tone = settled ? PALETTE.ink : owedToYou ? PALETTE.moneyIn : PALETTE.moneyOut;
  const caption = settled
    ? t('people.share.settled')
    : owedToYou
      ? t('people.share.willReceive')
      : t('people.share.youOwe');
  const shown = active.slice(0, MAX_ENTRIES);

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.brandRow}>
        <Text style={styles.brand}>TabKeep</Text>
        <Text style={styles.brandSub}>{t('people.share.statement')}</Text>
      </View>

      <Text style={styles.name} numberOfLines={2}>
        {person.name}
      </Text>

      <View style={styles.balanceBox}>
        <Text style={styles.caption}>{caption}</Text>
        <Text style={[styles.balance, { color: tone }]}>{formatAmount(Math.abs(balance))}</Text>
      </View>

      <View style={styles.totals}>
        <View style={styles.totalCell}>
          <Text style={styles.caption}>{t('people.share.given')}</Text>
          <Text style={[styles.totalValue, { color: PALETTE.moneyOut }]}>{formatAmount(totalGave)}</Text>
        </View>
        <View style={styles.totalCell}>
          <Text style={styles.caption}>{t('people.share.received')}</Text>
          <Text style={[styles.totalValue, { color: PALETTE.moneyIn }]}>{formatAmount(totalReceived)}</Text>
        </View>
      </View>

      <Text style={styles.section}>{t('people.share.recent')}</Text>
      {shown.map((entry) => {
        const gave = entry.direction === 'gave';
        return (
          <View key={entry.id} style={styles.entryRow}>
            <View style={styles.entryMain}>
              <Text style={styles.entryNote} numberOfLines={1}>
                {entry.note?.trim() || (gave ? t('people.share.gave') : t('people.share.got'))}
              </Text>
              <Text style={styles.entryDate}>{labelForIsoDate(entry.date, todayKey, language)}</Text>
            </View>
            <Text style={[styles.entryAmount, { color: gave ? PALETTE.moneyOut : PALETTE.moneyIn }]}>
              {gave ? '-' : '+'}
              {formatAmount(entry.amount)}
            </Text>
          </View>
        );
      })}
      {active.length > shown.length && (
        <Text style={styles.more}>{t('people.share.more', { count: active.length - shown.length })}</Text>
      )}

      <Text style={styles.footer}>{t('people.share.footer')}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_WIDTH,
    backgroundColor: PALETTE.paper,
    padding: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    borderBottomWidth: 2,
    borderBottomColor: PALETTE.brand,
    paddingBottom: 8,
    marginBottom: 16,
  },
  brand: { fontSize: 20, fontFamily: fontFamily.bodySemiBold, color: PALETTE.brand },
  brandSub: { fontSize: 12, color: PALETTE.muted, textTransform: 'uppercase', letterSpacing: 1 },
  name: { fontSize: 22, fontFamily: fontFamily.bodySemiBold, color: PALETTE.ink },
  balanceBox: {
    marginTop: 12,
    padding: 14,
    borderRadius: 10,
    backgroundColor: PALETTE.tint,
    borderWidth: 1,
    borderColor: PALETTE.rule,
  },
  caption: { fontSize: 12, color: PALETTE.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  balance: { fontSize: 30, fontFamily: fontFamily.bodySemiBold, marginTop: 4 },
  totals: { flexDirection: 'row', gap: 10, marginTop: 10 },
  totalCell: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PALETTE.rule,
  },
  totalValue: { fontSize: 16, fontFamily: fontFamily.bodySemiBold, marginTop: 3 },
  section: {
    marginTop: 18,
    marginBottom: 4,
    fontSize: 12,
    color: PALETTE.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.rule,
    gap: 10,
  },
  entryMain: { flex: 1 },
  entryNote: { fontSize: 14, color: PALETTE.ink },
  entryDate: { fontSize: 12, color: PALETTE.muted, marginTop: 1 },
  entryAmount: { fontSize: 14, fontFamily: fontFamily.bodySemiBold },
  more: { fontSize: 12, color: PALETTE.muted, marginTop: 8 },
  footer: { marginTop: 18, fontSize: 12, color: PALETTE.muted, textAlign: 'center' },
});
