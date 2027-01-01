import { NAMESPACES, translate } from '../i18n';
import { dayLabelForIso, isoDateFor } from '../lib/dateGroup';
import { BUILT_IN_CATEGORY_NAMES, DEFAULT_CATEGORIES, resolveCategory } from '../lib/categories';
import { useDialogStore } from '../store/useDialogStore';
import { confirmMoveToBin, confirmPermanentDelete } from '../store/useExpensesStore';
import { confirmMoveToBinPerson } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('../db/repositories/expenses', () => ({}));
jest.mock('../db/repositories/people', () => ({}));
jest.mock('../db/repositories/accounts', () => ({}));

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe.each(['expenses', 'categories'] as const)('namespace %s', (ns) => {
  const en = NAMESPACES.en[ns] as Record<string, string>;
  const ur = NAMESPACES.ur[ns] as Record<string, string>;

  it('has the same keys in en and ur', () => {
    expect(Object.keys(en).length).toBeGreaterThan(0);
    expect(Object.keys(ur).sort()).toEqual(Object.keys(en).sort());
  });

  it('has no empty strings and matching placeholders', () => {
    for (const key of Object.keys(en)) {
      expect(en[key].trim()).not.toBe('');
      expect(ur[key].trim()).not.toBe('');
      expect(placeholders(ur[key])).toBe(placeholders(en[key]));
    }
  });
});

describe('language-dependent behaviour', () => {
  afterEach(() => useSettingsStore.getState().setLanguage('ur'));

  it('resolves built-in category labels per language', () => {
    const expected = {
      en: ['Food', 'Rent', 'Bills', 'Transport', 'Other'],
      ur: ['Food', 'Rent', 'Bills', 'Transport', 'Other'],
    };
    for (const lang of ['en', 'ur'] as const) {
      useSettingsStore.getState().setLanguage(lang);
      const labels = BUILT_IN_CATEGORY_NAMES.map((n) => resolveCategory(n, DEFAULT_CATEGORIES, false).label);
      expect(labels).toEqual(expected[lang]);
    }
  });

  it('keeps custom and unknown category names untouched', () => {
    useSettingsStore.getState().setLanguage('ur');
    const custom = { id: 'c1', name: 'Gym', icon: 'tag' as const, color: '#F2726F' };
    expect(resolveCategory('Gym', [custom], false).label).toBe('Gym');
    expect(resolveCategory('Mystery', [], false).label).toBe('Mystery');
  });

  it('builds dialog text through t() in both languages', () => {
    useSettingsStore.getState().setLanguage('en');
    confirmMoveToBin('1', 'Lunch', () => {});
    expect(useDialogStore.getState().title).toBe('Move to bin?');
    expect(useDialogStore.getState().message).toContain('"Lunch"');
    expect(useDialogStore.getState().message).toContain('60 days');
    confirmPermanentDelete('1', 'Lunch');
    expect(useDialogStore.getState().confirmText).toBe('Delete forever');

    useSettingsStore.getState().setLanguage('ur');
    confirmMoveToBin('1', 'Lunch', () => {});
    expect(useDialogStore.getState().title).toBe('Bin mein daalein?');
    expect(useDialogStore.getState().message).toContain('60 din');
    confirmMoveToBinPerson('2', 'Ali');
    expect(useDialogStore.getState().message).toContain('"Ali"');
    expect(useDialogStore.getState().confirmText).toBe('Bin mein daalein');
  });

  it('pluralises the category delete message', () => {
    expect(translate('en', 'categories.delete.used', { count: 1, name: 'Gym' })).toContain('1 expense keeps');
    expect(translate('en', 'categories.delete.used', { count: 3, name: 'Gym' })).toContain('3 expenses keep');
  });

  it('derives the day label from the ISO date across a language switch', () => {
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const todayIso = isoDateFor(now);
    const yesterdayIso = isoDateFor(yesterday);
    useSettingsStore.getState().setLanguage('en');
    expect(dayLabelForIso(todayIso)).toBe('Today');
    expect(dayLabelForIso(yesterdayIso)).toBe('Yesterday');
    useSettingsStore.getState().setLanguage('ur');
    expect(dayLabelForIso(todayIso)).toBe('Today');
    expect(dayLabelForIso(yesterdayIso)).toBe('Yesterday');
    expect(dayLabelForIso('2025-03-05')).toBe('5 Mar');
    expect(dayLabelForIso('garbage')).toBe('garbage');
  });
});
