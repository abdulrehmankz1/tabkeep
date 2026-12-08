import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExpenseShareCard } from '../../src/components/ExpenseShareCard';
import { ShareCaptureHost, useShareCapture } from '../../src/components/ShareCapture';
import { Icon } from '../../src/components/icons';
import { OptionSheet } from '../../src/components/OptionSheet';
import { shareExpensePdf } from '../../src/lib/expenseReceiptPdf';
import { shareImageFile, showShareError } from '../../src/lib/shareFile';
import { useCategoryResolver } from '../../src/store/useCategoriesStore';
import { useT } from '../../src/i18n';
import { dayLabelForIso } from '../../src/lib/dateGroup';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safePush, safeBack } from '../../src/lib/navGuard';
import { confirmMoveToBin, useExpensesStore } from '../../src/store/useExpensesStore';
import { getCurrentCurrency, useSettingsStore } from '../../src/store/useSettingsStore';
import {
  borderWidth,
  minTouchTarget,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../../src/theme';

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const resolveCategory = useCategoryResolver();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const expense = useExpensesStore((s) => s.expenses.find((e) => e.id === id));
  const { cardRef, mounted, onLayout, capture } = useShareCapture();
  const sharingRef = useRef(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sharing, setSharing] = useState(false);

  const header = (
    <View style={styles.header}>
      <Pressable
        onPress={() => safeBack()}
        style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
        accessibilityRole="button"
        accessibilityLabel={t('categories.back')}
      >
        <Icon name="chevronleft" size={24} color={colors.textPrimary} strokeWidth={1.6} />
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">
        {t('expenses.detail.title')}
      </Text>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (!expense) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        {header}
        <Text style={styles.empty}>{t('expenses.detail.notFound')}</Text>
      </SafeAreaView>
    );
  }

  const meta = resolveCategory(expense.category);
  const symbol = getCurrentCurrency().symbol;
  const full = formatAmount(Math.abs(expense.amount));
  const digits = full.startsWith(`${symbol} `) ? full.slice(symbol.length + 1) : full;

  function handleEdit() {
    haptics.select();
    safePush({ pathname: '/add-expense', params: { id: expense!.id } });
  }

  function handleDelete() {
    confirmMoveToBin(expense!.id, expense!.note, () => safeBack());
  }

  const sourceLabel = expense.source === 'ocr' ? t('expenses.detail.source.ocr') : t('expenses.detail.source.manual');
  const dateLabel = dayLabelForIso(expense.date);

  async function runShare(task: () => Promise<void>) {
    if (sharingRef.current) return;
    sharingRef.current = true;
    setSheetOpen(false);
    setSharing(true);
    try {
      await task();
    } catch (error) {
      showShareError(error);
    } finally {
      sharingRef.current = false;
      setSharing(false);
    }
  }

  function handleSharePdf() {
    runShare(() =>
      shareExpensePdf(expense!, { categoryLabel: meta.label, dateLabel, sourceLabel }),
    );
  }

  function handleShareImage() {
    runShare(async () => {
      const uri = await capture();
      await shareImageFile(uri, `receipt-${expense!.note.trim().slice(0, 24) || expense!.date}`, t('expense.share.title'));
    });
  }

  const rows: { label: string; value: string; mono?: boolean }[] = [
    { label: t('expenses.detail.category'), value: meta.label },
    { label: t('expenses.detail.date'), value: dateLabel, mono: true },
    { label: t('expenses.detail.time'), value: expense.time, mono: true },
    {
      label: t('expenses.detail.source'),
      value: sourceLabel,
    },
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {header}

      <View style={styles.card}>
        <View style={[styles.iconWrap, { backgroundColor: meta.color }]}>
          <Icon name={meta.icon} size={24} color={colors.onCategory} strokeWidth={1.8} />
        </View>
        <View style={styles.amountRow} accessible accessibilityLabel={formatAmount(expense.amount)}>
          <Text style={styles.amountSymbol}>{expense.amount < 0 ? `-${symbol}` : symbol}</Text>
          <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {digits}
          </Text>
          <Text style={[styles.amountSymbol, styles.amountSymbolGhost]} importantForAccessibility="no" accessibilityElementsHidden>
            {expense.amount < 0 ? `-${symbol}` : symbol}
          </Text>
        </View>
        <Text style={styles.note} numberOfLines={3}>
          {expense.note}
        </Text>

        <View style={styles.ledger}>
          {rows.map((row, index) => (
            <View key={row.label} style={[styles.row, index === rows.length - 1 && styles.rowLast]}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              <Text style={[styles.rowValue, row.mono && styles.rowValueMono]} numberOfLines={1}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.button, styles.editButton, pressed && styles.editButtonPressed, sharing && styles.disabled]}
          onPress={() => {
            if (sharing) return;
            haptics.select();
            setSheetOpen(true);
          }}
          disabled={sharing}
          accessibilityRole="button"
          accessibilityLabel={t('expense.share')}
        >
          <Icon name="share" size={18} color={colors.textPrimary} strokeWidth={1.6} />
          <Text style={styles.editButtonText}>{t('expense.share')}</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.button, styles.editButton, pressed && styles.editButtonPressed]}
          onPress={handleEdit}
          accessibilityRole="button"
          accessibilityLabel={t('expenses.detail.edit')}
        >
          <Icon name="edit" size={18} color={colors.textPrimary} strokeWidth={1.6} />
          <Text style={styles.editButtonText}>{t('expenses.detail.edit')}</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.button, styles.deleteButton, pressed && styles.deleteButtonPressed]}
          onPress={handleDelete}
          accessibilityRole="button"
          accessibilityLabel={t('expenses.detail.moveToBin')}
        >
          <Icon name="trash" size={18} color={colors.moneyOut} strokeWidth={1.6} />
          <Text style={styles.deleteButtonText}>{t('expenses.detail.moveToBin')}</Text>
        </Pressable>
      </View>

      <ShareCaptureHost mounted={mounted} onLayout={onLayout}>
        <ExpenseShareCard
          ref={cardRef}
          amountText={formatAmount(Math.abs(expense.amount))}
          note={expense.note}
          categoryLabel={meta.label}
          categoryColor={meta.color}
          categoryIcon={meta.icon}
          dateLabel={dateLabel}
          time={expense.time}
          sourceLabel={sourceLabel}
        />
      </ShareCaptureHost>

      <OptionSheet
        visible={sheetOpen}
        title={t('expense.share.title')}
        options={[
          { key: 'pdf', icon: 'receipt', title: t('expense.share.pdf'), body: t('expense.share.pdfBody'), onPress: handleSharePdf },
          { key: 'image', icon: 'image', title: t('expense.share.image'), body: t('expense.share.imageBody'), onPress: handleShareImage },
        ]}
        onClose={() => setSheetOpen(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      minHeight: 52,
    },
    backButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    backButtonPressed: {
      backgroundColor: colors.raised,
    },
    headerSpacer: {
      width: minTouchTarget,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      marginHorizontal: spacing.md,
      marginTop: spacing.sm,
      paddingTop: spacing.lg,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xs,
      alignItems: 'center',
    },
    iconWrap: {
      width: 52,
      height: 52,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    amountRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      maxWidth: '100%',
    },
    amountSymbol: {
      ...textStyles.currencyPrefix,
      fontSize: 16,
      color: colors.textTertiary,
      marginRight: spacing.xs + 2,
    },
    amountSymbolGhost: {
      opacity: 0,
      marginRight: 0,
      marginLeft: spacing.xs + 2,
    },
    amount: {
      ...textStyles.heroAmount,
      color: colors.moneyOut,
      flexShrink: 1,
    },
    note: {
      ...textStyles.body,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
    ledger: {
      alignSelf: 'stretch',
      marginTop: spacing.md,
      borderTopWidth: borderWidth.hairline,
      borderTopColor: colors.rule,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      minHeight: minTouchTarget,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.ruleSoft,
    },
    rowLast: {
      borderBottomWidth: 0,
    },
    rowLabel: {
      ...textStyles.caption,
      fontSize: 14.5,
      color: colors.textTertiary,
    },
    rowValue: {
      ...textStyles.listItem,
      fontSize: 15,
      color: colors.textPrimary,
      flexShrink: 1,
      textAlign: 'right',
    },
    rowValueMono: {
      ...textStyles.numeric,
      fontSize: 14.5,
    },
    actions: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      gap: spacing.sm + 4,
    },
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      height: 48,
      borderRadius: radius.md,
    },
    editButton: {
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      boxShadow: `0 2px 0 ${colors.keyEdge}`,
    },
    editButtonPressed: {
      transform: [{ translateY: 2 }],
      boxShadow: 'none',
    },
    editButtonText: {
      ...textStyles.button,
      fontSize: 15,
      color: colors.textPrimary,
    },
    deleteButton: {
      backgroundColor: colors.moneyOutSoft,
    },
    deleteButtonPressed: {
      transform: [{ translateY: 1 }],
    },
    deleteButtonText: {
      ...textStyles.button,
      fontSize: 15,
      color: colors.moneyOut,
    },
    disabled: {
      opacity: 0.5,
    },
    empty: {
      ...textStyles.caption,
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.xl,
    },
  });
