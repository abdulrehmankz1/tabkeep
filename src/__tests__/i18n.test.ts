import { dictionaries, NAMESPACES, translate } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe('i18n dictionaries', () => {
  const names = Object.keys(NAMESPACES.en) as (keyof typeof NAMESPACES.en)[];

  it.each(names)('namespace %s has matching keys, no empty strings, same placeholders', (ns) => {
    const en = NAMESPACES.en[ns] as Record<string, string>;
    const ur = NAMESPACES.ur[ns] as Record<string, string>;
    if (Object.keys(en).length === 0 && Object.keys(ur).length === 0) return;
    expect(Object.keys(ur).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en)) {
      expect(en[key].trim()).not.toBe('');
      expect(ur[key].trim()).not.toBe('');
      expect(placeholders(ur[key])).toBe(placeholders(en[key]));
    }
  });

  it('has no key collisions across namespaces', () => {
    const seen = new Set<string>();
    for (const lang of ['en', 'ur'] as const) {
      seen.clear();
      for (const ns of names) {
        for (const key of Object.keys(NAMESPACES[lang][ns])) {
          expect(seen.has(key)).toBe(false);
          seen.add(key);
        }
      }
    }
  });
});

describe('translate', () => {
  it('interpolates placeholders', () => {
    expect(translate('en', 'about.version', { version: '2.1' })).toBe('Version 2.1');
    expect(translate('ur', 'backup.last', { time: '10:30' })).toContain('10:30');
  });

  it('leaves unknown placeholders untouched', () => {
    expect(translate('en', 'about.version', {})).toBe('Version {version}');
  });

  it('selects plural forms by count', () => {
    expect(translate('en', 'logsheets.rows', { count: 1 })).toBe('1 row');
    expect(translate('en', 'logsheets.rows', { count: 3 })).toBe('3 rows');
    expect(translate('en', 'logsheets.rows', { count: 0 })).toBe('0 rows');
  });

  it('uses the plain key when count is passed but no plural forms exist', () => {
    expect(translate('en', 'logsheets.batch.removeTitle', { count: 2, page: 4 })).toBe('Remove page 4?');
  });

  it('falls back to English then to the key', () => {
    dictionaries.ur['test.onlyEnglish'] = 'x';
    delete dictionaries.ur['test.onlyEnglish'];
    dictionaries.en['test.onlyEnglish'] = 'Only English';
    expect(translate('ur', 'test.onlyEnglish')).toBe('Only English');
    delete dictionaries.en['test.onlyEnglish'];
    expect(translate('ur', 'test.missing.key')).toBe('test.missing.key');
  });
});

describe('language setting', () => {
  it('defaults to English', () => {
    expect(useSettingsStore.getState().language).toBe('en');
  });
});
