import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_COLUMNS, LogColumnConfig, normalizeColumns } from '../lib/logSheetColumns';

interface LogColumnsState {
  defaultColumns: LogColumnConfig;
  setDefaultColumns: (config: LogColumnConfig) => void;
}

// Column template applied to new scanned and manual log sheets.
export const useLogColumnsStore = create<LogColumnsState>()(
  persist(
    (set) => ({
      defaultColumns: DEFAULT_COLUMNS,
      setDefaultColumns: (config) => set({ defaultColumns: config }),
    }),
    {
      name: 'tabkeep-log-columns',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ defaultColumns: s.defaultColumns }),
      merge: (persisted, current) => ({
        ...current,
        defaultColumns: normalizeColumns((persisted as Partial<LogColumnsState> | undefined)?.defaultColumns) ?? DEFAULT_COLUMNS,
      }),
    },
  ),
);

export const getDefaultLogColumns = (): LogColumnConfig => useLogColumnsStore.getState().defaultColumns;
