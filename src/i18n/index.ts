import { useMemo } from 'react';
import { useSettingsStore } from '../store/useSettingsStore';
import type { Language } from '../store/useSettingsStore';
import enAbout from './locales/en/about';
import enAccount from './locales/en/account';
import enAccounts from './locales/en/accounts';
import enAuth from './locales/en/auth';
import enBackup from './locales/en/backup';
import enBin from './locales/en/bin';
import enCalculator from './locales/en/calculator';
import enCategories from './locales/en/categories';
import enCommon from './locales/en/common';
import enDates from './locales/en/dates';
import enExpenses from './locales/en/expenses';
import enExport from './locales/en/export';
import enGoals from './locales/en/goals';
import enHome from './locales/en/home';
import enIncome from './locales/en/income';
import enKeypad from './locales/en/keypad';
import enLogsheets from './locales/en/logsheets';
import enNav from './locales/en/nav';
import enPeople from './locales/en/people';
import enReports from './locales/en/reports';
import enRequests from './locales/en/requests';
import enSettings from './locales/en/settings';
import urAbout from './locales/ur/about';
import urAccount from './locales/ur/account';
import urAccounts from './locales/ur/accounts';
import urAuth from './locales/ur/auth';
import urBackup from './locales/ur/backup';
import urBin from './locales/ur/bin';
import urCalculator from './locales/ur/calculator';
import urCategories from './locales/ur/categories';
import urCommon from './locales/ur/common';
import urDates from './locales/ur/dates';
import urExpenses from './locales/ur/expenses';
import urExport from './locales/ur/export';
import urGoals from './locales/ur/goals';
import urHome from './locales/ur/home';
import urIncome from './locales/ur/income';
import urKeypad from './locales/ur/keypad';
import urLogsheets from './locales/ur/logsheets';
import urNav from './locales/ur/nav';
import urPeople from './locales/ur/people';
import urReports from './locales/ur/reports';
import urRequests from './locales/ur/requests';
import urSettings from './locales/ur/settings';

export type { Language };

type Dictionary = Record<string, string>;
type Params = Record<string, string | number>;

export const NAMESPACES = {
  en: {
    common: enCommon,
    auth: enAuth,
    account: enAccount,
    settings: enSettings,
    backup: enBackup,
    bin: enBin,
    about: enAbout,
    logsheets: enLogsheets,
    people: enPeople,
    nav: enNav,
    calculator: enCalculator,
    keypad: enKeypad,
    dates: enDates,
    home: enHome,
    reports: enReports,
    requests: enRequests,
    expenses: enExpenses,
    categories: enCategories,
    accounts: enAccounts,
    income: enIncome,
    goals: enGoals,
    export: enExport,
  },
  ur: {
    common: urCommon,
    auth: urAuth,
    account: urAccount,
    settings: urSettings,
    backup: urBackup,
    bin: urBin,
    about: urAbout,
    logsheets: urLogsheets,
    people: urPeople,
    nav: urNav,
    calculator: urCalculator,
    keypad: urKeypad,
    dates: urDates,
    home: urHome,
    reports: urReports,
    requests: urRequests,
    expenses: urExpenses,
    categories: urCategories,
    accounts: urAccounts,
    income: urIncome,
    goals: urGoals,
    export: urExport,
  },
} as const;

function merge(byNamespace: Record<string, Dictionary>): Dictionary {
  return Object.assign({}, ...Object.values(byNamespace));
}

export const dictionaries: Record<Language, Dictionary> = {
  en: merge(NAMESPACES.en as Record<string, Dictionary>),
  ur: merge(NAMESPACES.ur as Record<string, Dictionary>),
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  ur: 'Roman Urdu',
  en: 'English',
};

export function translate(language: Language, key: string, params?: Params): string {
  const dict = dictionaries[language];
  let resolved = key;
  if (params && typeof params.count === 'number') {
    const form = params.count === 1 ? 'one' : 'other';
    resolved = `${key}.${form}`;
    if (dict[resolved] === undefined && dictionaries.en[resolved] === undefined) resolved = key;
  }
  const template = dict[resolved] ?? dictionaries.en[resolved] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] === undefined ? match : String(params[name]),
  );
}

export function t(key: string, params?: Params): string {
  return translate(useSettingsStore.getState().language, key, params);
}

export function useLanguage(): Language {
  return useSettingsStore((s) => s.language);
}

export function useT(): (key: string, params?: Params) => string {
  const language = useLanguage();
  return useMemo(() => (key, params) => translate(language, key, params), [language]);
}
