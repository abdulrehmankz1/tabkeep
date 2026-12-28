import { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  IconTile,
  Monogram,
  PageTitle,
  SettingsGroup,
  SettingsRow,
  TILE_INSET,
} from '../src/components/settings/SettingsList';
import { BinRowActions, FinanceBinSections, useFinanceBin } from '../src/components/bin/FinanceBin';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { AppText, EmptyState, ScreenHeader } from '../src/components/ui';
import { useT } from '../src/i18n';
import { BIN_RETENTION_DAYS, daysLeftInBin } from '../src/lib/bin';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { showActionError } from '../src/lib/saveError';
import { confirmPermanentDelete, useExpensesStore } from '../src/store/useExpensesStore';
import { confirmPermanentDeletePerson, usePeopleStore } from '../src/store/usePeopleStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { spacing, useTheme } from '../src/theme';

export default function Bin() {
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  useSettingsStore((s) => s.currencyCode);
  const allExpenses = useExpensesStore((s) => s.expenses);
  const binnedExpenses = useMemo(() => allExpenses.filter((e) => e.deletedAt), [allExpenses]);
  const restoreExpense = useExpensesStore((s) => s.restoreExpense);
  const purgeExpiredExpenses = useExpensesStore((s) => s.purgeExpiredBinItems);

  const allPeople = usePeopleStore((s) => s.people);
  const binnedPeople = useMemo(() => allPeople.filter((p) => p.deletedAt), [allPeople]);
  const restorePerson = usePeopleStore((s) => s.restorePerson);
  const purgeExpiredPeople = usePeopleStore((s) => s.purgeExpiredBinItems);

  useEffect(() => {
    purgeExpiredExpenses().catch((error) => console.warn('[bin] purge expenses failed', error));
    purgeExpiredPeople().catch((error) => console.warn('[bin] purge people failed', error));
  }, [purgeExpiredExpenses, purgeExpiredPeople]);

  const financeBin = useFinanceBin();
  const isEmpty =
    binnedExpenses.length === 0 && binnedPeople.length === 0 && financeBin.count === 0;

  async function handleRestoreExpense(id: string) {
    try {
      await restoreExpense(id);
      haptics.success();
    } catch (error) {
      showActionError(t('bin.restoreExpenseFailed'), error);
    }
  }

  async function handleRestorePerson(id: string) {
    try {
      await restorePerson(id);
      haptics.success();
    } catch (error) {
      showActionError(t('bin.restorePersonFailed'), error);
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader />

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]} showsVerticalScrollIndicator={false}>
        <PageTitle title={t('bin.title')}>
          {!isEmpty && (
            <AppText variant="caption" tone="secondary">
              {t('bin.subtitle', { days: BIN_RETENTION_DAYS })}
            </AppText>
          )}
        </PageTitle>

        {isEmpty && (
          <EmptyState
            icon="trash"
            title={t('bin.empty')}
            body={t('bin.subtitle', { days: BIN_RETENTION_DAYS })}
            style={styles.empty}
          />
        )}

        {binnedExpenses.length > 0 && (
          <FadeInUpView index={0} animateLayout>
            <SettingsGroup
              title={`${t('bin.expenses')} · ${binnedExpenses.length}`}
              inset={TILE_INSET}
            >
              {binnedExpenses.map((item) => (
                <SettingsRow
                  key={item.id}
                  leading={<IconTile icon={item.icon} />}
                  title={item.note}
                  meta={`${formatAmount(Math.abs(item.amount))} · ${t('bin.daysLeft', { count: daysLeftInBin(item.deletedAt!) })}`}
                  chevron={false}
                  titleLines={1}
                  trailing={
                    <BinRowActions
                      restoreLabel={`${t('bin.restore')}, ${item.note}`}
                      deleteLabel={`${t('common.delete')}, ${item.note}`}
                      onRestore={() => handleRestoreExpense(item.id)}
                      onDelete={() => confirmPermanentDelete(item.id, item.note)}
                    />
                  }
                />
              ))}
            </SettingsGroup>
          </FadeInUpView>
        )}

        {binnedPeople.length > 0 && (
          <FadeInUpView index={1} animateLayout>
            <SettingsGroup title={`${t('bin.people')} · ${binnedPeople.length}`} inset={TILE_INSET}>
              {binnedPeople.map((item) => (
                <SettingsRow
                  key={item.id}
                  leading={<Monogram name={item.name} photo={null} size={40} />}
                  title={item.name}
                  meta={t('bin.daysLeft', { count: daysLeftInBin(item.deletedAt!) })}
                  chevron={false}
                  titleLines={1}
                  trailing={
                    <BinRowActions
                      restoreLabel={`${t('bin.restore')}, ${item.name}`}
                      deleteLabel={`${t('common.delete')}, ${item.name}`}
                      onRestore={() => handleRestorePerson(item.id)}
                      onDelete={() => confirmPermanentDeletePerson(item.id, item.name)}
                    />
                  }
                />
              ))}
            </SettingsGroup>
          </FadeInUpView>
        )}

        <FinanceBinSections bin={financeBin} startIndex={2} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen },
  empty: { marginTop: spacing.xxl },
});
