import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../src/components/icons';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import { IncomeDetailSkeleton } from '../../src/components/skeleton/IncomeSkeletons';
import {
  ActionButton,
  AppText,
  Card,
  IconButton,
  Row,
  ScreenHeader,
  splitAmount,
  SummaryCard,
} from '../../src/components/ui';
import { useT } from '../../src/i18n';
import { dayLabelForIso } from '../../src/lib/dateGroup';
import { haptics } from '../../src/lib/haptics';
import { safeBack, safePush } from '../../src/lib/navGuard';
import { useAccount } from '../../src/store/useAccountsStore';
import { useIncomeCategoryResolver } from '../../src/store/useIncomeCategoriesStore';
import { deleteIncomeWithUndo, useIncomeStore } from '../../src/store/useIncomeStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { borderWidth, radius, spacing, useTheme } from '../../src/theme';

export default function IncomeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useSettingsStore((s) => s.currencyCode);
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const resolve = useIncomeCategoryResolver();
  const income = useIncomeStore((s) => s.incomes.find((i) => i.id === id && !i.deletedAt));
  const hydrated = useIncomeStore((s) => s.hydrated);
  const account = useAccount(income?.accountId);

  if (!income) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        <ScreenHeader title={t('income.detail.title')} />
        {hydrated ? (
          <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
            {t('income.detail.notFound')}
          </AppText>
        ) : (
          <IncomeDetailSkeleton />
        )}
      </SafeAreaView>
    );
  }

  const meta = resolve(income.category);
  const dateLabel = dayLabelForIso(income.date);
  const parts = splitAmount(Math.abs(income.amount));
  const sourceLabel =
    income.source === 'ocr' ? t('expenses.detail.source.ocr') : t('expenses.detail.source.manual');

  function handleEdit() {
    haptics.select();
    safePush({ pathname: '/add-income', params: { id: income!.id } });
  }

  async function handleDelete() {
    haptics.warning();
    if (await deleteIncomeWithUndo(income!.id)) safeBack();
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        title={t('income.detail.title')}
        right={
          <IconButton
            icon="edit"
            accessibilityLabel={t('income.detail.edit')}
            onPress={handleEdit}
          />
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        <FadeInUpView index={0}>
          <SummaryCard
            testID="income-summary"
            layout="compact"
            tone="in"
            leading={<Icon name={meta.icon} size={20} color={colors.moneyIn} />}
            eyebrow={meta.label}
            trailing={[dateLabel, income.time].filter(Boolean).join(' · ')}
            valuePrefix={parts.symbol}
            value={parts.number}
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
            <Row
              title={t('income.account')}
              value={account?.name ?? '—'}
              testID="income-detail-account"
            />
            <Row title={t('expenses.detail.date')} value={dateLabel} />
            <Row title={t('expenses.detail.time')} value={income.time} />
            <Row title={t('expenses.detail.source')} value={sourceLabel} />
            {!!income.note?.trim() && (
              <Row title={t('expenses.noteA11y')} value={income.note.trim()} />
            )}
          </Card>
        </FadeInUpView>

        <FadeInUpView index={2}>
          <ActionButton
            variant="danger"
            icon="trash"
            label={t('income.detail.delete')}
            onPress={handleDelete}
            style={[styles.delete, { borderColor: colors.border }]}
          />
        </FadeInUpView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  details: { borderRadius: radius.card, borderWidth: borderWidth.hairline },
  delete: { marginTop: spacing.sm, borderWidth: borderWidth.strong },
  missing: { marginTop: spacing.xl, paddingHorizontal: spacing.screen },
});
