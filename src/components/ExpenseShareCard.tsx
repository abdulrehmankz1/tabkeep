import { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import { lightColors, radius, textStyles } from '../theme';
import { Icon, IconName } from './icons';

interface ExpenseShareCardProps {
  amountText: string;
  note: string;
  categoryLabel: string;
  categoryColor: string;
  categoryIcon: IconName;
  dateLabel: string;
  time: string;
  sourceLabel: string;
}

const C = lightColors;

export const EXPENSE_SHARE_CARD_WIDTH = 360;

export const ExpenseShareCard = forwardRef<View, ExpenseShareCardProps>(
  function ExpenseShareCard(props, ref) {
    const t = useT();
    const rows: [string, string][] = [
      [t('expenses.detail.category'), props.categoryLabel],
      [t('expenses.detail.date'), props.dateLabel],
      [t('expenses.detail.time'), props.time],
      [t('expenses.detail.source'), props.sourceLabel],
    ];
    const note = props.note.trim();

    return (
      <View ref={ref} collapsable={false} style={styles.card}>
        <View style={styles.brandRow}>
          <View style={styles.brandLeft}>
            <View style={styles.brandMark} />
            <Text allowFontScaling={false} style={styles.brand}>
              TabKeep
            </Text>
          </View>
          <View style={styles.badge}>
            <Text allowFontScaling={false} style={styles.badgeText}>
              {t('share.receiptBadge')}
            </Text>
          </View>
        </View>
        <View style={styles.panel}>
          <View style={styles.labelRow}>
            <View style={styles.catTile}>
              <Icon name={props.categoryIcon} size={20} color={props.categoryColor} />
            </View>
            <Text allowFontScaling={false} style={styles.amountLabel}>
              {t('share.amountSpent')}
            </Text>
          </View>
          <View style={styles.amountRow}>
            <Icon name="arrowout" size={26} color={C.moneyOut} strokeWidth={2.2} />
            <Text
              allowFontScaling={false}
              style={styles.amount}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {`-${props.amountText}`}
            </Text>
          </View>
          <Text allowFontScaling={false} style={[styles.note, !note && styles.noteEmpty]}>
            {note || '-'}
          </Text>
        </View>
        <View style={[styles.panel, styles.ledger]}>
          {rows.map(([k, v], i) => (
            <View key={k} style={[styles.row, i > 0 && styles.rowDivided]}>
              <Text allowFontScaling={false} style={styles.rowLabel}>
                {k}
              </Text>
              <Text allowFontScaling={false} style={styles.rowValue}>
                {v}
              </Text>
            </View>
          ))}
        </View>
        <Text allowFontScaling={false} style={styles.footer}>
          {t('share.footer')}
        </Text>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  card: {
    width: EXPENSE_SHARE_CARD_WIDTH,
    backgroundColor: C.bgPrimary,
    padding: 20,
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMark: { width: 14, height: 14, borderRadius: 4, backgroundColor: C.textPrimary },
  brand: { ...textStyles.title, fontFamily: textStyles.screenTitle.fontFamily, color: C.textPrimary },
  badge: {
    backgroundColor: C.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  badgeText: { ...textStyles.stamp, color: C.onAccent },
  panel: {
    backgroundColor: C.bgSurface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: C.borderSoft,
    padding: 16,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catTile: {
    width: 40,
    height: 40,
    borderRadius: radius.tile,
    backgroundColor: C.bgSurfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountLabel: { ...textStyles.label, color: C.textSecondary },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  amount: {
    ...textStyles.heroAmount,
    fontFamily: textStyles.screenTitle.fontFamily,
    color: C.moneyOut,
    flexShrink: 1,
  },
  note: { ...textStyles.body, color: C.textPrimary, marginTop: 8 },
  noteEmpty: { color: C.textTertiary },
  ledger: { paddingVertical: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
    paddingVertical: 12,
  },
  rowDivided: { borderTopWidth: 1, borderTopColor: C.borderSoft },
  rowLabel: { ...textStyles.label, color: C.textSecondary, paddingTop: 2 },
  rowValue: { ...textStyles.bodyStrong, color: C.textPrimary, flexShrink: 1, textAlign: 'right' },
  footer: { ...textStyles.meta, color: C.textTertiary, textAlign: 'center', marginTop: 2 },
});
