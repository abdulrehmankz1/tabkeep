import { forwardRef, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import {
  categoryShares,
  activeExpenses,
  shareExpenseListPdf,
  sumSpent,
  ExpenseListItem,
} from '../lib/expenseListPdf';
import { formatAmount } from '../lib/money';
import { shareImageFile, showShareError } from '../lib/shareFile';
import { useCategoryResolver } from '../store/useCategoriesStore';
import { chartPaletteLight, lightColors, radius, spacing, textStyles, useTheme } from '../theme';
import { Icon } from './icons';
import { OptionSheet } from './OptionSheet';
import { ShareCaptureHost, useShareCapture } from './ShareCapture';

const CARD_WIDTH = 360;
const TOP_COUNT = 4;

interface CardProps {
  expenses: readonly ExpenseListItem[];
  periodLabel: string;
  categoryLabel: (name: string) => string;
}

export const ExpenseListShareCard = forwardRef<View, CardProps>(function ExpenseListShareCard(
  { expenses, periodLabel, categoryLabel },
  ref,
) {
  const t = useT();
  const live = useMemo(() => activeExpenses(expenses), [expenses]);
  const total = sumSpent(live);
  const top = useMemo(() => categoryShares(live).slice(0, TOP_COUNT), [live]);
  const barTotal = top.reduce((a, c) => a + Math.max(0, c.total), 0);
  return (
    <View ref={ref} collapsable={false} style={cardStyles.card}>
      <View style={cardStyles.brandRow}>
        <View style={cardStyles.brandLeft}>
          <View style={cardStyles.brandMark} />
          <Text allowFontScaling={false} style={cardStyles.brand}>
            TabKeep
          </Text>
        </View>
        <View style={cardStyles.badge}>
          <Text allowFontScaling={false} style={cardStyles.period}>
            {periodLabel}
          </Text>
        </View>
      </View>
      <View style={cardStyles.panel}>
        <Text allowFontScaling={false} style={cardStyles.label}>
          {t('share.totalSpent')}
        </Text>
        <Text
          allowFontScaling={false}
          style={cardStyles.total}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
        >
          {formatAmount(total)}
        </Text>
        <Text allowFontScaling={false} style={cardStyles.count}>
          {t('share.entries', { count: live.length })}
        </Text>
      </View>
      {top.length > 0 && (
        <View style={cardStyles.panel}>
          <Text allowFontScaling={false} style={cardStyles.sectionTitle}>
            {t('share.topCategories')}
          </Text>
          <View style={cardStyles.bar}>
            {top.map((c, i) => (
              <View
                key={c.name}
                style={[
                  cardStyles.segment,
                  {
                    flex: barTotal > 0 ? Math.max(c.total, barTotal * 0.02) : 1,
                    backgroundColor: chartPaletteLight[i % chartPaletteLight.length],
                  },
                ]}
              />
            ))}
          </View>
          {top.map((c, i) => (
            <View key={c.name} style={[cardStyles.row, i > 0 && cardStyles.rowDivided]}>
              <View
                style={[
                  cardStyles.swatch,
                  { backgroundColor: chartPaletteLight[i % chartPaletteLight.length] },
                ]}
              />
              <Text allowFontScaling={false} style={cardStyles.rowName}>
                {categoryLabel(c.name)}
              </Text>
              <Text allowFontScaling={false} style={cardStyles.rowPct}>
                {c.percent}%
              </Text>
              <Text allowFontScaling={false} style={cardStyles.rowValue}>
                {formatAmount(c.total)}
              </Text>
            </View>
          ))}
        </View>
      )}
      <Text allowFontScaling={false} style={cardStyles.footer}>
        {t('share.footer')}
      </Text>
    </View>
  );
});

const P = lightColors;

const cardStyles = StyleSheet.create({
  card: { width: CARD_WIDTH, backgroundColor: P.bgPrimary, padding: 20, gap: 12 },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 4,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMark: { width: 14, height: 14, borderRadius: 4, backgroundColor: P.textPrimary },
  brand: { ...textStyles.title, fontFamily: textStyles.screenTitle.fontFamily, color: P.textPrimary },
  badge: {
    flexShrink: 1,
    backgroundColor: P.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  period: { ...textStyles.stamp, color: P.onAccent },
  panel: {
    backgroundColor: P.bgSurface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: P.borderSoft,
    padding: 16,
  },
  label: { ...textStyles.label, color: P.textSecondary },
  total: {
    ...textStyles.heroAmount,
    fontFamily: textStyles.screenTitle.fontFamily,
    color: P.textPrimary,
    marginTop: 6,
    maxWidth: '100%',
  },
  count: { ...textStyles.meta, color: P.textTertiary, marginTop: 4 },
  sectionTitle: { ...textStyles.bodyStrong, color: P.textPrimary },
  bar: { flexDirection: 'row', height: 12, gap: 3, marginTop: 12, marginBottom: 6 },
  segment: { height: 12, borderRadius: radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowDivided: { borderTopWidth: 1, borderTopColor: P.borderSoft },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  rowName: { ...textStyles.body, color: P.textPrimary, flex: 1 },
  rowPct: { ...textStyles.numericSmall, color: P.textSecondary },
  rowValue: { ...textStyles.numericSmall, fontFamily: textStyles.bodyStrong.fontFamily, color: P.textPrimary },
  footer: { ...textStyles.meta, color: P.textTertiary, textAlign: 'center', marginTop: 2 },
});

interface ControlProps {
  expenses: readonly ExpenseListItem[];
  periodLabel: string;
}

export function ExpenseListShareControl({ expenses, periodLabel }: ControlProps) {
  const t = useT();
  const colors = useTheme();
  const resolveCategory = useCategoryResolver();
  const { cardRef, mounted, onLayout, capture } = useShareCapture();
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const empty = useMemo(() => activeExpenses(expenses).length === 0, [expenses]);
  const categoryLabel = useCallback(
    (name: string) => resolveCategory(name).label,
    [resolveCategory],
  );

  const run = useCallback(async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setOpen(false);
    setWorking(true);
    try {
      await task();
    } catch (error) {
      showShareError(error);
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }, []);

  const sharePdf = () =>
    run(() =>
      shareExpenseListPdf(
        expenses,
        {
          periodLabel,
          generatedOn: new Date().toLocaleDateString(),
          title: t('share.statementTitle'),
          categoryLabel,
        },
        t('share.pdf'),
      ),
    );

  const shareImage = () =>
    run(async () => {
      const uri = await capture();
      await shareImageFile(uri, periodLabel, t('share.image'));
    });

  return (
    <>
      <Pressable
        style={({ pressed }) => [
          styles.button,
          (empty || working) && styles.disabled,
          pressed && styles.pressed,
        ]}
        onPress={() => setOpen(true)}
        disabled={empty || working}
        accessibilityRole="button"
        accessibilityLabel={empty ? t('share.empty') : t('expenses.share')}
        accessibilityState={{ disabled: empty || working }}
      >
        <Icon name="share" size={22} color={colors.textPrimary} />
      </Pressable>
      <OptionSheet
        visible={open}
        title={t('expenses.share')}
        subtitle={periodLabel}
        onClose={() => setOpen(false)}
        options={[
          {
            key: 'pdf',
            icon: 'share',
            title: t('share.pdf'),
            body: t('share.pdfBody'),
            onPress: sharePdf,
          },
          {
            key: 'image',
            icon: 'share',
            title: t('share.image'),
            body: t('share.imageBody'),
            onPress: shareImage,
          },
        ]}
      />
      <ShareCaptureHost mounted={mounted} onLayout={onLayout}>
        <ExpenseListShareCard
          ref={cardRef}
          expenses={expenses}
          periodLabel={periodLabel}
          categoryLabel={categoryLabel}
        />
      </ShareCaptureHost>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
