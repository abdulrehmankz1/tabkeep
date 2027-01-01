import { createElement } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

type Href = { pathname: string; params: Record<string, string> };

const mockRouterPush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({
    schema: sch,
    migrations: mig,
    useWebWorker: false,
    useIncrementalIndexedDB: false,
  });
  return {
    database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }),
    getDatabaseSetupError: () => null,
  };
});
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    push: (href: unknown) => mockRouterPush(href),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/ui/BottomSheet', () => {
  const { createElement: h } = require('react');
  const { View } = require('react-native');
  return {
    BottomSheet: ({ visible, children }: { visible: boolean; children: unknown }) =>
      visible ? h(View, { testID: 'sheet' }, children) : null,
  };
});
jest.mock('../components/people/ViewingBadge', () => ({
  ViewingBadge: () => null,
  badgeKind: () => 'none',
}));

import PeopleMonthScreen from '../../app/people-month';
import { database } from '../db/index';
import { calculateBalance } from '../lib/balance';
import { useDialogStore } from '../store/useDialogStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const store = () => usePeopleStore.getState();
const mounted: ReactTestRenderer[] = [];
let clock = new Date(2027, 0, 15, 12).getTime();

function setNow(year: number, month: number, day: number) {
  clock = new Date(year, month - 1, day, 12).getTime();
  jest.setSystemTime(clock);
}

function later(ms: number) {
  clock += ms;
  jest.setSystemTime(clock);
}

async function addEntries(
  personId: string,
  rows: [note: string, direction: 'gave' | 'received', rupees: number, at: Date][],
) {
  for (const [note, direction, rupees, at] of rows) {
    await store().addEntry(personId, { amount: rupees * 100, direction, note, occurredAt: at });
  }
}

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

async function seedAreesh(): Promise<string> {
  const id = await store().addPerson('Areesh');
  await addEntries(id, [
    ['nov-gave', 'gave', 5000, at(2026, 11, 12)],
    ['dec-got', 'received', 2000, at(2026, 12, 1, 0, 0)],
    ['dec-gave', 'gave', 1000, at(2026, 12, 31, 23, 59)],
    ['jan-got', 'received', 4500, at(2027, 1, 1, 0, 0)],
  ]);
  return id;
}

function open(params: Record<string, string> = {}): ReactTestRenderer {
  mockParams = params;
  let r!: ReactTestRenderer;
  act(() => {
    r = create(createElement(PeopleMonthScreen));
  });
  mounted.push(r);
  return r;
}

function textOf(node: ReactTestInstance): string {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
}

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAll((n) => (n.type as unknown) === 'Text').map(textOf);
}

function labels(r: ReactTestRenderer): string[] {
  return r.root
    .findAll((n) => typeof n.type === 'string' && !!n.props.accessibilityLabel)
    .map((n) => n.props.accessibilityLabel as string);
}

function figures(r: ReactTestRenderer): string[] {
  return labels(r).filter((l) => /^(Previous balance|Received in|Given in|Pichla baqi|\w+ mein)/.test(l));
}

function press(r: ReactTestRenderer, match: string) {
  const target = r.root.findAll(
    (n) =>
      typeof n.type !== 'string' &&
      typeof n.props.onPress === 'function' &&
      (String(n.props.accessibilityLabel ?? '').includes(match) || textOf(n).includes(match)),
  );
  if (!target.length) throw new Error(`Nothing pressable matches "${match}"`);
  act(() => target[target.length - 1].props.onPress());
}

const lastHref = () => mockRouterPush.mock.calls.at(-1)?.[0] as Href | string;

beforeEach(async () => {
  jest.useFakeTimers({
    now: clock,
    doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'setInterval', 'clearInterval'],
  });
  setNow(2027, 1, 15);
  mockRouterPush.mockClear();
  useSettingsStore.setState({ language: 'en' });
  await database.write(() => database.unsafeResetDatabase());
  await store().hydrate();
});

afterEach(async () => {
  act(() => {
    while (mounted.length) mounted.pop()!.unmount();
  });
  useSnackbarStore.getState().hide();
  useDialogStore.getState().hide();
  await new Promise((resolve) => setTimeout(resolve, 650));
  jest.useRealTimers();
});

describe('months of one person across a year boundary', () => {
  it('chains every opening to the previous closing and files midnight entries correctly', async () => {
    const r = open({ personId: await seedAreesh() });
    expect(texts(r)).toEqual(
      expect.arrayContaining(['January 2027', 'Balance now', '- Rs. 500', 'You owe Areesh']),
    );
    expect(figures(r)).toEqual([
      'Previous balance, Owes you Rs. 4,000',
      'Received in January, Rs. 4,500',
      'Given in January, Rs. 0',
    ]);

    press(r, 'Previous month');
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'December 2026',
        'Balance at end of December',
        '+ Rs. 4,000',
        'Areesh owes you',
      ]),
    );
    expect(figures(r)).toEqual([
      'Previous balance, Owes you Rs. 5,000',
      'Received in December, Rs. 2,000',
      'Given in December, Rs. 1,000',
    ]);
    expect(texts(r).filter((x) => /^(nov|dec|jan)-/.test(x))).toEqual(['dec-gave', 'dec-got']);
    expect(texts(r).filter((x) => x.startsWith('Bal Rs.'))).toEqual(['Bal Rs. 4,000', 'Bal Rs. 3,000']);

    press(r, 'Previous month');
    expect(figures(r)[0]).toBe('Previous balance, Settled');
    press(r, 'Previous month');
    expect(texts(r)).toEqual(
      expect.arrayContaining(['October 2026', 'All settled', 'No entries in October']),
    );
  });

  it('keeps the previous balance and names the month end for an empty past month', async () => {
    setNow(2027, 3, 10);
    const r = open({ personId: await seedAreesh(), month: '1' });
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'February 2027',
        'Balance at end of February',
        '- Rs. 500',
        'No entries in February',
      ]),
    );
    expect(figures(r)[0]).toBe('Previous balance, You owe Rs. 500');
  });
});

describe('entries dated in the future', () => {
  it('counts one later this month but leaves one next month out of the balance', async () => {
    const id = await store().addPerson('Areesh');
    await addEntries(id, [['later-this-month', 'gave', 300, at(2027, 1, 28)]]);
    const before = texts(open({ personId: id }));
    expect(before).toEqual(expect.arrayContaining(['Balance now', '+ Rs. 300', 'later-this-month']));
    expect(calculateBalance(store().people[0].entries)).toBe(30_000);

    await act(() => addEntries(id, [['next-month', 'gave', 900, at(2027, 2, 2)]]));
    const after = texts(mounted[0]);
    expect(after).toEqual(
      expect.arrayContaining([
        'Balance at end of January',
        'Entries dated after January are not included.',
        '+ Rs. 300',
      ]),
    );
    expect(after).not.toContain('Balance now');
    expect(after).not.toContain('next-month');
    expect(calculateBalance(store().people[0].entries)).toBe(120_000);
  });
});

describe('everyone', () => {
  it('includes a carried balance without activity, skips settled and binned, and carries the month', async () => {
    const areesh = await seedAreesh();
    const bilal = await store().addPerson('Bilal');
    await addEntries(bilal, [['old', 'received', 9000, at(2026, 8, 1)]]);
    const sana = await store().addPerson('Sana');
    await addEntries(sana, [
      ['s1', 'gave', 50, at(2026, 9, 1)],
      ['s2', 'received', 50, at(2026, 9, 2)],
    ]);
    const binned = await store().addPerson('Binned');
    await addEntries(binned, [['x', 'gave', 7777, at(2026, 12, 5)]]);
    await store().moveToBin(binned);

    const r = open();
    press(r, 'Previous month');
    expect(figures(r)).toEqual(['Received in December, Rs. 2,000', 'Given in December, Rs. 1,000']);
    const rows = labels(r).filter((l) => /owe/.test(l));
    expect(rows).toEqual([
      'You owe Bilal Rs. 9,000. Received Rs. 0\nGiven Rs. 0',
      'Areesh owes you Rs. 4,000. Received Rs. 2,000\nGiven Rs. 1,000',
    ]);
    expect(texts(r).join('|')).not.toMatch(/Sana|Binned/);

    press(r, 'Areesh owes you');
    const href = lastHref() as Href;
    expect(href.pathname).toBe('/people-month');
    expect(href.params.personId).toBe(areesh);
    const opened = open(href.params);
    expect(texts(opened)).toEqual(
      expect.arrayContaining(["Areesh's monthly summary", 'December 2026', '+ Rs. 4,000']),
    );
  });

  it('drops a person from an open screen when they are binned and returns them on restore', async () => {
    const id = await seedAreesh();
    const everyone = open();
    expect(texts(everyone)).toContain('Areesh');
    await act(() => store().moveToBin(id));
    expect(texts(everyone)).toContain('No entries in January');
    await act(() => store().restorePerson(id));
    expect(texts(everyone)).toContain('Areesh');
  });

  it('replaces an open person month with the missing message when they are binned', async () => {
    const id = await seedAreesh();
    const one = open({ personId: id });
    expect(texts(one)).toContain('Balance now');
    await act(() => store().moveToBin(id));
    expect(texts(one)).toEqual(['This person no longer exists.']);
  });
});

describe('editing and deleting from a filtered month', () => {
  it('deletes the entry, recalculates, and undo brings it back', async () => {
    const id = await seedAreesh();
    const r = open({ personId: id, month: '1' });
    press(r, 'dec-got');
    press(r, 'Delete entry');
    expect(useDialogStore.getState()).toMatchObject({ visible: true, title: 'Delete entry?' });
    expect(texts(r)).toContain('dec-got');

    await act(async () => {
      useDialogStore.getState().confirm();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(texts(r)).not.toContain('dec-got');
    expect(texts(r)).toEqual(expect.arrayContaining(['+ Rs. 6,000', 'Bal Rs. 6,000']));
    expect(figures(r)[1]).toBe('Received in December, Rs. 0');

    await act(async () => {
      useSnackbarStore.getState().action();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['dec-got', '+ Rs. 4,000']));
  });

  it('shows the empty month after its only entry is deleted', async () => {
    const r = open({ personId: await seedAreesh() });
    press(r, 'jan-got');
    press(r, 'Delete entry');
    await act(async () => {
      useDialogStore.getState().confirm();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['No entries in January', '+ Rs. 4,000']));
  });

  it('opens the editor for that entry and follows it when its date moves to another month', async () => {
    const id = await seedAreesh();
    const r = open({ personId: id, month: '1' });
    press(r, 'dec-gave');
    press(r, 'Edit entry');
    const target = store().people[0].entries.find((e) => e.note === 'dec-gave')!;
    const url = new URL(lastHref() as string, 'app://x');
    expect(url.pathname).toBe('/add-transaction');
    expect(Object.fromEntries(url.searchParams)).toEqual({ personId: id, entryId: target.id });

    await act(() =>
      store().updateEntry(id, target.id, {
        amount: 150_000,
        direction: 'gave',
        note: 'dec-gave',
        occurredAt: at(2027, 1, 3).getTime(),
      }),
    );
    expect(texts(r)).not.toContain('dec-gave');
    expect(texts(r)).toContain('+ Rs. 3,000');
    press(r, 'Next month');
    expect(texts(r)).toContain('dec-gave');
    expect(figures(r)).toEqual([
      'Previous balance, Owes you Rs. 3,000',
      'Received in January, Rs. 4,500',
      'Given in January, Rs. 1,500',
    ]);
    expect(texts(r)).toContain('Balance now');
  });
});

describe('Roman Urdu', () => {
  beforeEach(() => useSettingsStore.setState({ language: 'ur' }));

  it('words the person month without English leftovers', async () => {
    const r = open({ personId: await seedAreesh(), month: '1' });
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'Areesh ka mahine ka hisaab',
        'December ke aakhir ka balance',
        'Areesh ne aap ko dene hain',
      ]),
    );
    expect(figures(r)).toEqual([
      'Pichla baqi, Aap ko milne hain Rs. 5,000',
      'December mein mile, Rs. 2,000',
      'December mein diye, Rs. 1,000',
    ]);
    expect(texts(r).join('|')).not.toMatch(/Previous balance|Received|Given|Balance at end|people\./);
  });

  it('words the everyone view, the empty month and the future note', async () => {
    const id = await seedAreesh();
    await addEntries(id, [['feb', 'gave', 10, at(2027, 2, 1)]]);
    const r = open();
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'Mahine ka hisaab',
        'January ke aakhir ka balance',
        'January ke baad ki entries is mein shamil nahi.',
      ]),
    );
    expect(texts(r)).toContain('Mile Rs. 4,500\nDiye Rs. 0');
    for (let i = 0; i < 3; i++) press(r, 'Pichla month');
    expect(texts(r)).toContain('October mein koi entry nahi');
  });
});

it('moves to the new current month when the day rolls over while open', async () => {
  const id = await seedAreesh();
  setNow(2027, 1, 31);
  const r = open({ personId: id });
  expect(texts(r)).toContain('January 2027');
  later(24 * 60 * 60 * 1000);
  await act(() => store().hydrate());
  expect(texts(r)).toEqual(expect.arrayContaining(['February 2027', 'Balance now', '- Rs. 500']));
});
