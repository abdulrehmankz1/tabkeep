import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePayerName } from '../../src/components/accounts/usePayerName';
import { ExpenseShareCard } from '../../src/components/ExpenseShareCard';
import { Icon } from '../../src/components/icons';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import { ShareCaptureHost, useShareCapture } from '../../src/components/ShareCapture';
import {
  ActionButton,
  AppText,
  Card,
  IconButton,
  OptionSheet,
  Row,
  ScreenHeader,
  splitAmount,
  SummaryCard,
} from '../../src/components/ui';
import { useT } from '../../src/i18n';
import { expenseAccountId } from '../../src/lib/accountBalance';
import { dayLabelForIso } from '../../src/lib/dateGroup';
import { payerPersonId } from '../../src/lib/expensePayer';
import { shareExpensePdf } from '../../src/lib/expenseReceiptPdf';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safeBack, safePush } from '../../src/lib/navGuard';
import { shareImageFile, showShareError } from '../../src/lib/shareFile';
import { useAccountsStore } from '../../src/store/useAccountsStore';
import { useCategoryResolver } from '../../src/store/useCategoriesStore';
import { confirmMoveToBin, useExpensesStore } from '../../src/store/useExpensesStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { borderWidth, radius, spacing, useTheme } from '../../src/theme';

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const colors = useTheme();
  const resolveCategory = useCategoryResolver();
  const expense = useExpensesStore((s) => s.expenses.find((e) => e.id === id));
  const accountName = useAccountsStore((s) => {
    const accountId = id ? expenseAccountId(id, s.links, s.accounts) : undefined;
    return s.accounts.find((a) => a.id === accountId)?.name;
  });
  const payerName = usePayerName(
    useAccountsStore((s) => (id ? payerPersonId(s.links.get(id)?.accountId) : undefined)),
  );
  const { cardRef, mounted, onLayout, capture } = useShareCapture();
  const sharingRef = useRef(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sharing, setSharing] = useState(false);

  if (!expense) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        <ScreenHeader title={t('expenses.detail.title')} />
        <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
          {t('expenses.detail.notFound')}
        </AppText>
      </SafeAreaView>
    );
  }

  const meta = resolveCategory(expense.category);
  const sourceLabel =
    expense.source === 'ocr' ? t('expenses.detail.source.ocr') : t('expenses.detail.source.manual');
  const dateLabel = dayLabelForIso(expense.date);
  const amountParts = splitAmount(Math.abs(expense.amount));

  function handleEdit() {
    haptics.select();
    safePush({ pathname: '/add-expense', params: { id: expense!.id } });
  }

  function handleDelete() {
    confirmMoveToBin(expense!.id, expense!.note, () => safeBack());
  }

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
      await shareImageFile(
        uri,
        `receipt-${expense!.note.trim().slice(0, 24) || expense!.date}`,
        t('expense.share.title'),
      );
    });
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        title={t('expenses.detail.title')}
        right={
          <>
            <IconButton
              icon="share"
              disabled={sharing}
              accessibilityLabel={t('expense.share')}
              onPress={() => {
                haptics.select();
                setSheetOpen(true);
              }}
            />
            <IconButton
              icon="edit"
              accessibilityLabel={t('expenses.detail.edit')}
              onPress={handleEdit}
            />
          </>
        }
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <FadeInUpView index={0}>
          <SummaryCard
            testID="expense-summary"
            layout="compact"
            leading={<Icon name={meta.icon} size={20} color={colors.textPrimary} />}
            eyebrow={meta.label}
            trailing={[dateLabel, expense.time].filter(Boolean).join(' · ')}
            valuePrefix={amountParts.symbol}
            value={amountParts.number}
          />
        </FadeInUpView>

        <FadeInUpView index={1}>
          <Card
            style={[
              styles.details,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
            ]}
          >
            <Row title={t('expenses.detail.category')} value={meta.label} />
            {!!payerName && (
              <Row
                title={t('expenses.payer.title')}
                value={payerName}
                testID="expense-detail-payer"
              />
            )}
            {!payerName && !!accountName && (
              <Row
                title={t('income.account')}
                value={accountName}
                testID="expense-detail-account"
              />
            )}
            <Row title={t('expenses.detail.date')} value={dateLabel} />
            <Row title={t('expenses.detail.time')} value={expense.time} />
            <Row title={t('expenses.detail.source')} value={sourceLabel} />
            {!!expense.note.trim() && (
              <Row title={t('expenses.noteA11y')} value={expense.note.trim()} />
            )}
          </Card>
        </FadeInUpView>

        <FadeInUpView index={2}>
          <ActionButton
            variant="danger"
            icon="trash"
            label={t('expenses.detail.moveToBin')}
            onPress={handleDelete}
            style={[styles.delete, { borderColor: colors.border }]}
          />
        </FadeInUpView>
      </ScrollView>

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
          {
            key: 'pdf',
            icon: 'receipt',
            title: t('expense.share.pdf'),
            body: t('expense.share.pdfBody'),
            onPress: handleSharePdf,
          },
          {
            key: 'image',
            icon: 'image',
            title: t('expense.share.image'),
            body: t('expense.share.imageBody'),
            onPress: handleShareImage,
          },
        ]}
        onClose={() => setSheetOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  details: {
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
  },
  delete: { marginTop: spacing.sm, borderWidth: borderWidth.strong },
  missing: { marginTop: spacing.xl, paddingHorizontal: spacing.screen },
});
