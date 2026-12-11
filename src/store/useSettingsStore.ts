import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CURRENCIES, CurrencyOption } from '../data/currencies';

export type ThemePreference = 'dark' | 'light' | 'system';
export type Language = 'ur' | 'en';

interface SettingsState {
  currencyCode: string;
  setCurrency: (code: string) => void;
  themePreference: ThemePreference;
  setThemePreference: (theme: ThemePreference) => void;
  language: Language;
  setLanguage: (language: Language) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      currencyCode: 'PKR',
      setCurrency: (code) => set({ currencyCode: code }),
      themePreference: 'dark',
      setThemePreference: (theme) => set({ themePreference: theme }),
      language: 'en',
      setLanguage: (language) => set({ language }),
    }),
    {
      name: 'tabkeep-settings',
      version: 1,
      migrate: (persisted) => ({ ...(persisted as object), language: 'en' }) as SettingsState,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export function getCurrentCurrency(): CurrencyOption {
  const code = useSettingsStore.getState().currencyCode;
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}
