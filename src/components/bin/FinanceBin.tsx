import { ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { t, useT } from '../../i18n';
import { daysLeftInBin } from '../../lib/bin';
import { movementFromTransfer } from '../../lib/entryMovement';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { showActionError } from '../../lib/saveError';
import { useAccountsStore } from '../../store/useAccountsStore';
import { useDialogStore } from '../../store/useDialogStore';
import { useGoalsStore } from '../../store/useGoalsStore';
import { useIncomeCategoryResolver } from '../../store/useIncomeCategoriesStore';
import { useIncomeStore } from '../../store/useIncomeStore';
import { spacing, useTheme } from '../../theme';
import type { IconName } from '../icons';
import { FadeInUpView } from '../motion/FadeInUpView';
import { IconTile, SettingsGroup, SettingsRow, TILE_INSET } from '../settings/SettingsList';
import { IconButton } from '../ui';

const ACTION_SIZE = 40;
const ACTION_ICON = 20;

export function BinRowActions({
  restoreLabel,
  deleteLabel,
  onRestore,
  onDelete,
}: {
  restoreLabel: string;
  deleteLabel: string;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const colors = useTheme();
  return (
    <View style={styles.actions}>
      <IconButton
        icon="rotateccw"
        filled
        size={ACTION_SIZE}
        iconSize={ACTION_ICON}
        accessibilityLabel={restoreLabel}
        onPress={onRestore}
      />
      <IconButton
        icon="trash"
        size={ACTION_SIZE}
        iconSize={ACTION_ICON}
        color={colors.moneyOut}
        accessibilityLabel={deleteLabel}
        onPress={onDelete}
      />
    </View>
  );
}

export function useFinanceBin() {
  const accounts = useAccountsStore((s) => s.accounts);
  const transfers = useAccountsStore((s) => s.transfers);
  const incomes = useIncomeStore((s) => s.incomes);
  const goals = useGoalsStore((s) => s.goals);
  const entries = useGoalsStore((s) => s.entries);
  return useMemo(() => {
    const liveGoals = new Set(goals.filter((g) => !g.deletedAt).map((g) => g.id));
    const bin = {
      accounts: accounts.filter((a) => a.deletedAt),
      transfers: transfers.filter((x) => x.deletedAt && !movementFromTransfer(x)),
      incomes: incomes.filter((i) => i.deletedAt),
      goals: goals.filter((g) => g.deletedAt),
      entries: entries.filter(
        (e) => e.deletedAt && e.kind !== 'purchase' && liveGoals.has(e.goalId),
      ),
    };
    const count =
      bin.accounts.length +
      bin.transfers.length +
      bin.incomes.length +
      bin.goals.length +
      bin.entries.length;
    return {
      ...bin,
      count,
      accountNames: new Map(accounts.map((a) => [a.id, a.name])),
      goalNames: new Map(goals.map((g) => [g.id, g.name])),
    };
  }, [accounts, transfers, incomes, goals, entries]);
}

type FinanceBinData = ReturnType<typeof useFinanceBin>;

interface BinRow {
  id: string;
  title: string;
  amount?: number;
  deletedAt: number;
  leading: ReactNode;
  restore: () => Promise<void>;
  remove: () => Promise<void>;
}

function confirmForever(name: string, run: () => Promise<void>) {
  useDialogStore.getState().show({
    title: t('expenses.delete.title'),
    message: t('expenses.delete.message', { name }),
    confirmText: t('expenses.delete.confirm'),
    destructive: true,
    onConfirm: async () => {
      try {
        await run();
      } catch (error) {
        showActionError(t('bin.deleteFailed'), error);
      }
    },
  });
}

function BinGroup({ title, rows, index }: { title: string; rows: BinRow[]; index: number }) {
  const t = useT();
  if (rows.length === 0) return null;

  async function restore(row: BinRow) {
    try {
      await row.restore();
      haptics.success();
    } catch (error) {
      showActionError(t('bin.restoreFailed'), error);
    }
  }

  return (
    <FadeInUpView index={index} animateLayout>
      <SettingsGroup title={`${title} · ${rows.length}`} inset={TILE_INSET}>
        {rows.map((row) => {
          const days = t('bin.daysLeft', { count: daysLeftInBin(row.deletedAt) });
          return (
            <SettingsRow
              key={row.id}
              leading={row.leading}
              title={row.title}
              meta={row.amount === undefined ? days : `${formatAmount(row.amount)} · ${days}`}
              chevron={false}
              titleLines={1}
              trailing={
                <BinRowActions
                  restoreLabel={`${t('bin.restore')}, ${row.title}`}
                  deleteLabel={`${t('common.delete')}, ${row.title}`}
                  onRestore={() => restore(row)}
                  onDelete={() => confirmForever(row.title, row.remove)}
                />
              }
            />
          );
        })}
      </SettingsGroup>
    </FadeInUpView>
  );
}

export function FinanceBinSections({
  bin,
  startIndex,
}: {
  bin: FinanceBinData;
  startIndex: number;
}) {
  const t = useT();
  const resolveIncome = useIncomeCategoryResolver();
  const accountsStore = useAccountsStore.getState;
  const goalsStore = useGoalsStore.getState;
  const name = (id: string) => bin.accountNames.get(id) ?? '';

  const accountRows: BinRow[] = bin.accounts.map((a) => ({
    id: a.id,
    title: a.name,
    deletedAt: a.deletedAt!,
    leading: <IconTile icon={a.icon as IconName} />,
    restore: () => accountsStore().restoreAccount(a.id),
    remove: () => accountsStore().permanentlyDelete(a.id),
  }));
  const transferRows: BinRow[] = bin.transfers.map((x) => ({
    id: x.id,
    title: `${name(x.fromAccountId)} → ${name(x.toAccountId)}`,
    amount: x.amount,
    deletedAt: x.deletedAt!,
    leading: <IconTile icon="swap" />,
    restore: () => accountsStore().restoreTransfer(x.id),
    remove: () => accountsStore().permanentlyDeleteTransfer(x.id),
  }));
  const incomeRows: BinRow[] = bin.incomes.map((i) => {
    const category = resolveIncome(i.category);
    return {
      id: i.id,
      title: i.note?.trim() || category.label,
      amount: i.amount,
      deletedAt: i.deletedAt!,
      leading: <IconTile icon={category.icon} />,
      restore: () => useIncomeStore.getState().restoreIncome(i.id),
      remove: () => useIncomeStore.getState().permanentlyDelete(i.id),
    };
  });
  const goalRows: BinRow[] = bin.goals.map((g) => ({
    id: g.id,
    title: g.name,
    deletedAt: g.deletedAt!,
    leading: <IconTile icon={g.icon as IconName} />,
    restore: () => goalsStore().restoreGoal(g.id),
    remove: () => goalsStore().permanentlyDelete(g.id),
  }));
  const entryRows: BinRow[] = bin.entries.map((e) => ({
    id: e.id,
    title: `${t(`goals.entry.${e.kind}`)} · ${bin.goalNames.get(e.goalId) ?? ''}`,
    amount: e.amount,
    deletedAt: e.deletedAt!,
    leading: <IconTile icon={e.kind === 'withdraw' ? 'minus' : 'plus'} />,
    restore: () => goalsStore().restoreEntry(e.id),
    remove: () => goalsStore().permanentlyDeleteEntry(e.id),
  }));

  return (
    <>
      <BinGroup title={t('bin.accounts')} rows={accountRows} index={startIndex} />
      <BinGroup title={t('bin.transfers')} rows={transferRows} index={startIndex + 1} />
      <BinGroup title={t('bin.income')} rows={incomeRows} index={startIndex + 2} />
      <BinGroup title={t('bin.goals')} rows={goalRows} index={startIndex + 3} />
      <BinGroup title={t('bin.goalEntries')} rows={entryRows} index={startIndex + 4} />
    </>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginRight: -(ACTION_SIZE - ACTION_ICON) / 2,
  },
});
