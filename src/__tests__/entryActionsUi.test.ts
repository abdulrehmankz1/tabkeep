import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = { duration: () => chain, easing: () => chain };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    Easing: { bezier: () => ({}) },
    FadeIn: chain,
    FadeOut: chain,
    SlideInDown: chain,
    SlideOutDown: chain,
    useReducedMotion: () => true,
    useSharedValue: (v: number) => ({ value: v, get: () => v, set: () => undefined }),
    useAnimatedStyle: () => ({}),
    withRepeat: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    cancelAnimation: () => undefined,
  };
});

import { EntryActionsSheet } from '../components/people/EntryActionsSheet';
import {
  buildEditRoute,
  buildEntryActionOptions,
  parseEditDefaults,
  parseEntryIdParam,
} from '../components/people/entryActions';
import { dictionaries } from '../i18n';

const labels = { edit: 'Edit entry', editBody: 'eb', delete: 'Delete entry', deleteBody: 'db' };

describe('entry action helpers', () => {
  it('builds edit then delete options with destructive delete', () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const options = buildEntryActionOptions(labels, { onEdit, onDelete });
    expect(options.map((o) => o.key)).toEqual(['edit', 'delete']);
    expect(options.map((o) => o.destructive)).toEqual([false, true]);
    options[0].onPress();
    options[1].onPress();
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('builds an encoded edit route', () => {
    expect(buildEditRoute('p1', 'e 2')).toBe('/add-transaction?personId=p1&entryId=e%202');
  });

  it('parses edit defaults from an entry', () => {
    const d = parseEditDefaults({ amount: 12550, direction: 'received', note: 'rent', occurredAt: 1700000000000 });
    expect(d).toEqual({ amount: 12550, direction: 'received', note: 'rent', date: new Date(1700000000000) });
    expect(parseEditDefaults({ amount: 1, direction: 'gave', occurredAt: 5 })?.note).toBe('');
    expect(parseEditDefaults(undefined)).toBeNull();
  });

  it('parses the entryId param', () => {
    expect(parseEntryIdParam(undefined)).toBeUndefined();
    expect(parseEntryIdParam('')).toBeUndefined();
    expect(parseEntryIdParam('abc')).toBe('abc');
    expect(parseEntryIdParam(['x', 'y'])).toBe('x');
  });
});

describe('entry i18n keys', () => {
  it('has every people.entry/people.tx key in en and ur', () => {
    const keys = Object.keys(dictionaries.en).filter((k) => k.startsWith('people.entry.') || k.startsWith('people.tx.'));
    expect(keys.length).toBeGreaterThan(10);
    for (const k of keys) expect(dictionaries.ur[k]).toBeTruthy();
  });
});

describe('EntryActionsSheet', () => {
  function render(visible: boolean, onPress = jest.fn()): ReactTestRenderer {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        createElement(EntryActionsSheet, {
          visible,
          title: 'Entry',
          summary: 'Gave Rs 100, 1 Jan',
          note: 'lunch',
          closeLabel: 'Close',
          onClose: jest.fn(),
          options: buildEntryActionOptions(labels, { onEdit: onPress, onDelete: jest.fn() }),
        }),
      );
    });
    return r;
  }

  it('renders summary, note and both options', () => {
    const json = JSON.stringify(render(true).toJSON());
    expect(json).toContain('Gave Rs 100, 1 Jan');
    expect(json).toContain('lunch');
    expect(json).toContain('Edit entry');
    expect(json).toContain('Delete entry');
  });

  it('invokes the option handler on press', () => {
    const onPress = jest.fn();
    const r = render(true, onPress);
    const btn = r.root.findAll((n) => n.props.testID === 'option-edit' && typeof n.props.onPress === 'function')[0];
    act(() => btn.props.onPress());
    expect(onPress).toHaveBeenCalled();
  });

  it('renders the options as one grouped list with a red delete row and no tinted fills', () => {
    const r = render(true);
    const labels = r.root
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('option-') && typeof n.props.onPress === 'function')
      .map((n) => n.props.testID);
    expect(labels).toEqual(['option-edit', 'option-delete']);
    expect(JSON.stringify(r.toJSON())).not.toMatch(/moneyOutSoft|moneyInSoft/);
  });

  it('renders nothing when hidden', () => {
    expect(JSON.stringify(render(false).toJSON())).not.toContain('Edit entry');
  });
});
