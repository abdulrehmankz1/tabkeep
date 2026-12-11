import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { database } from '../db';
import { fetchAllExpensesRaw, prepareReplaceAllExpenses } from '../db/repositories/expenses';
import { fetchAllLogSheetsRaw, prepareReplaceAllLogSheets } from '../db/repositories/logSheets';
import { fetchAllPeopleRaw, prepareReplaceAllPeople } from '../db/repositories/people';
import { useCategoriesStore } from '../store/useCategoriesStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { flushLogSheetWrites, useLogSheetsStore } from '../store/useLogSheetsStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';
import {
  BACKUP_VERSION,
  BackupPayload,
  customCategoriesForRestore,
  isValidBackupPayload,
  logSheetsForRestore,
} from './backupPayload';
import { photoExists } from './logSheetPhotos';

export { BackupPayload, isValidBackupPayload } from './backupPayload';

export async function createBackupPayload(): Promise<BackupPayload> {
  const settings = useSettingsStore.getState();
  await flushLogSheetWrites();
  const [expenses, people, logSheets] = await Promise.all([
    fetchAllExpensesRaw(),
    fetchAllPeopleRaw(),
    fetchAllLogSheetsRaw(),
  ]);
  return {
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    expenses,
    people,
    logSheets,
    customCategories: useCategoriesStore.getState().customs,
    categoriesSeeded: true,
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
      const ops = [
        ...(await prepareReplaceAllExpenses(data.expenses)),
        ...(await prepareReplaceAllPeople(data.people)),
        ...(logSheets ? await prepareReplaceAllLogSheets(logSheets) : []),
      ];
      await database.batch(ops);
    });
    useSettingsStore.setState({
      currencyCode: data.settings.currencyCode,
      themePreference: data.settings.themePreference,
    });
    if (customCategories) useCategoriesStore.getState().replaceAll(customCategories, data.categoriesSeeded === true);
  } finally {
    await Promise.allSettled([
      useExpensesStore.getState().hydrate(),
      usePeopleStore.getState().hydrate(),
      useLogSheetsStore.getState().hydrate(),
    ]);
  }
  return 'restored';
}
