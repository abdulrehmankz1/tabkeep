import AsyncStorage from '@react-native-async-storage/async-storage';
import { database } from '../db';
import { hydrateFinance } from '../store/financeHydration';
import { useBatchScanStore } from '../store/useBatchScanStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useLogSheetsStore } from '../store/useLogSheetsStore';
import { usePeopleStore } from '../store/usePeopleStore';

const OWNER_KEY = 'tabkeep-data-owner';

let cachedOwner: string | null | undefined;

export class LocalDataKeptError extends Error {}

export async function claimLocalData(userId: string, confirmWipe: () => Promise<boolean>): Promise<void> {
  if (cachedOwner === undefined) cachedOwner = await AsyncStorage.getItem(OWNER_KEY);
  if (cachedOwner === userId) return;

  if (cachedOwner !== null) {
    if (!(await confirmWipe())) throw new LocalDataKeptError();
    useBatchScanStore.getState().clear();
    useLogSheetsStore.getState().setDraft(null);
    await database.write(() => database.unsafeResetDatabase());
    await Promise.all([
      useExpensesStore.getState().hydrate(),
      usePeopleStore.getState().hydrate(),
      useLogSheetsStore.getState().hydrate(),
      hydrateFinance(),
    ]);
  }

  await AsyncStorage.setItem(OWNER_KEY, userId);
  cachedOwner = userId;
}
