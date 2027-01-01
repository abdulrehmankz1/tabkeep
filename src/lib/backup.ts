import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { database } from '../db';
import {
  fetchAllAccountsRaw,
  fetchAllExpenseLinks,
  fetchAllTransfersRaw,
  prepareReplaceAllAccounts,
  prepareReplaceExpenseLinks,
} from '../db/repositories/accounts';
import { fetchAllExpensesRawWithIds, prepareReplaceAllExpenses } from '../db/repositories/expenses';
import { fetchAllGoalsRaw, prepareReplaceAllGoals } from '../db/repositories/goals';
import { fetchAllIncomesRaw, prepareReplaceAllIncomes } from '../db/repositories/incomes';
import { fetchAllLogSheetsRaw, prepareReplaceAllLogSheets } from '../db/repositories/logSheets';
import { fetchAllPeopleRawWithIds, prepareReplaceAllPeople } from '../db/repositories/people';
import { hydrateFinance } from '../store/financeHydration';
import { useCategoriesStore } from '../store/useCategoriesStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { flushLogSheetWrites, useLogSheetsStore } from '../store/useLogSheetsStore';
import { useIncomeCategoriesStore } from '../store/useIncomeCategoriesStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { movementsForRestore, packMovements } from './backupMovements';
import {
  BACKUP_VERSION,
  BackupPayload,
  customCategoriesForRestore,
  financeForRestore,
  isValidBackupPayload,
  logSheetsForRestore,
} from './backupPayload';
import { packPayers, payerLinksForRestore, peopleForRestore } from './backupPayers';
import { photoExists } from './logSheetPhotos';

export { BackupPayload, isValidBackupPayload } from './backupPayload';

export async function createBackupPayload(): Promise<BackupPayload> {
  const settings = useSettingsStore.getState();
  await flushLogSheetWrites();
  const [expenses, people, logSheets, accounts, transfers, expenseAccounts, incomes, goalData] =
    await Promise.all([
      fetchAllExpensesRawWithIds(),
      fetchAllPeopleRawWithIds(),
      fetchAllLogSheetsRaw(),
      fetchAllAccountsRaw(),
      fetchAllTransfersRaw(),
      fetchAllExpenseLinks(),
      fetchAllIncomesRaw(),
      fetchAllGoalsRaw(),
    ]);
  const packed = packMovements(people, transfers);
  return {
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    ...packPayers(expenses, packed.people, expenseAccounts),
    logSheets,
    customCategories: useCategoriesStore.getState().customs,
    categoriesSeeded: true,
    accounts,
    transfers: packed.transfers,
    incomes,
    goals: goalData.goals,
    goalEntries: goalData.goalEntries,
    incomeCategories: useIncomeCategoriesStore.getState().customs,
    settings: { currencyCode: settings.currencyCode, themePreference: settings.themePreference },
  };
}

export async function exportBackup(): Promise<void> {
  const payload = await createBackupPayload();
  const file = new File(Paths.cache, 'tabkeep-backup.json');
  file.create({ overwrite: true });
  file.write(JSON.stringify(payload, null, 2));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
}

export async function importBackup(): Promise<'restored' | 'canceled'> {
  const picked = await File.pickFileAsync({ mimeTypes: 'application/json' });
  if (picked.canceled) return 'canceled';

  const text = await picked.result.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not a valid TabKeep backup.');
  }
  if (!isValidBackupPayload(data)) {
    throw new Error('This file is not a valid TabKeep backup.');
  }

  const logSheets = logSheetsForRestore(data, photoExists);
  const customCategories = customCategoriesForRestore(data);
  await flushLogSheetWrites();
  try {
    // One write + one batch so a failure leaves the existing data untouched.
    await database.write(async () => {
      const expenseOps = await prepareReplaceAllExpenses(data.expenses);
      const created = data.expenses.length ? expenseOps.slice(-data.expenses.length) : [];
      const expenseIds = created.map((m) => m.id);
      const finance = financeForRestore(data, expenseIds);
      const people = peopleForRestore(data, expenseIds);
      const peopleOps = await prepareReplaceAllPeople(people);
      const entryCount = people.reduce((n, p) => n + p.entries.length, 0);
      const newIds = peopleOps
        .slice(peopleOps.length - entryCount - people.length)
        .map((m) => m.id);
      const entryIds = newIds.slice(0, entryCount);
      const personIds = newIds.slice(entryCount);
      const transfers = finance && [
        ...movementsForRestore(
          people,
          { personIds, entryIds },
          new Set(finance.accounts.map((a) => a.id)),
        ),
        ...finance.transfers,
      ];
      const links = [
        ...payerLinksForRestore(data, expenseIds, personIds),
        ...(finance?.expenseAccounts ?? []),
      ];
      const ops = [
        ...expenseOps,
        ...peopleOps,
        ...(logSheets ? await prepareReplaceAllLogSheets(logSheets) : []),
        ...(finance && transfers
          ? [
              ...(await prepareReplaceAllAccounts(finance.accounts, transfers)),
              ...(await prepareReplaceAllIncomes(finance.incomes)),
              ...(await prepareReplaceAllGoals(finance.goals, finance.goalEntries)),
            ]
          : []),
        ...(finance || links.length ? await prepareReplaceExpenseLinks(links) : []),
      ];
      await database.batch(ops);
    });
    useSettingsStore.setState({
      currencyCode: data.settings.currencyCode,
      themePreference: data.settings.themePreference,
    });
    if (customCategories)
      useCategoriesStore.getState().replaceAll(customCategories, data.categoriesSeeded === true);
    if (data.incomeCategories)
      useIncomeCategoriesStore.getState().replaceAll(data.incomeCategories);
  } finally {
    await Promise.allSettled([
      useExpensesStore.getState().hydrate(),
      usePeopleStore.getState().hydrate(),
      useLogSheetsStore.getState().hydrate(),
      hydrateFinance(),
    ]);
  }
  return 'restored';
}
