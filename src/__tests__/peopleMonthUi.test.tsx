import { createElement } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-reanimated', () => {
  const { FlatList } = require('react-native');
  const base = require('./fixtures/reanimatedMock.cjs');
  return { ...base, default: { ...base.default, FlatList } };
});
jest.mock('../lib/navGuard', () => ({
  safeBack: jest.fn(),
  safePush: (href: unknown) => mockPush(href),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/icons', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: object) => h('Icon', props) };
});
jest.mock('../components/people/ViewingBadge', () => ({
  ViewingBadge: () => null,
  badgeKind: () => 'none',
}));
jest.mock('../components/people/LiveShareSheet', () => ({ LiveShareSheet: () => null }));
jest.mock('../components/people/RemindSheet', () => ({ RemindSheet: () => null }));
jest.mock('../components/people/PersonShareCard', () => ({ PersonShareCard: () => null }));
jest.mock('../components/ShareCapture', () => ({
  ShareCaptureHost: () => null,
  useShareCapture: () => ({ cardRef: {}, mounted: false, onLayout: jest.fn(), capture: jest.fn() }),
}));
jest.mock('../lib/useScrollToTopOnBlur', () => ({ useScrollToTopOnBlur: jest.fn() }));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));
jest.mock('../lib/personStatementPdf', () => ({ sharePersonStatementPdf: jest.fn() }));
jest.mock('../lib/shareFile', () => ({ shareImageFile: jest.fn(), showShareError: jest.fn() }));
jest.mock('../store/useProfileStore', () => ({
  useProfile: () => ({ name: 'Owner' }),
  useProfileStore: (select: (s: { name: string }) => unknown) => select({ name: 'Owner' }),
}));
jest.mock('../store/useShareStore', () => {
  const state = {
    shares: {},
    startPolling: jest.fn(),
    stopPolling: jest.fn(),
    refresh: jest.fn().mockResolvedValue(undefined),
  };
  const useShareStore = (sel: (s: typeof state) => unknown) => sel(state);
  useShareStore.getState = () => state;
  return { useShareStore };
});

import PeopleTab from '../../app/(tabs)/people';
import PeopleMonthScreen from '../../app/people-month';
import PersonDetail from '../../app/person/[id]';
import { closingWords, parseMonthOffset, peopleMonthRoute } from '../components/people/monthView';
import { SummaryCard } from '../components/ui/SummaryCard';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';

const NOW = new Date(2026, 11, 20, 12);

function entry(
  id: string,
  date: string,
  direction: PersonEntry['direction'],
  rupees: number,
): PersonEntry {
  const [y, m, d] = date.split('-').map(Number);
  return {
    id,
    date,
    direction,
    amount: rupees * 100,
    note: id,
    time: '12:00 PM',
    occurredAt: new Date(y, m - 1, d, 12).getTime(),
  };
}

const areesh: MockPerson = {
  id: 'areesh',
  name: 'Areesh',
  entries: [
    entry('dec-got', '2026-12-10', 'received', 300),
    entry('dec-gave', '2026-12-05', 'gave', 700),
    entry('nov-got', '2026-11-15', 'received', 2500),
    entry('oct-gave', '2026-10-01', 'gave', 2000),
  ],
};
const bilal: MockPerson = {
  id: 'bilal',
  name: 'Bilal',
  entries: [entry('b-oct', '2026-10-03', 'gave', 900)],
};
const settled: MockPerson = {
  id: 'settled',
  name: 'Sana',
  entries: [entry('s1', '2026-09-03', 'gave', 50), entry('s2', '2026-09-04', 'received', 50)],
};
const binned: MockPerson = {
  id: 'binned',
  name: 'Binned',
  deletedAt: 1,
  entries: [entry('x1', '2026-12-03', 'gave', 9999)],
};

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

function renderMonth(params: Record<string, string> = {}) {
  mockParams = params;
  return render(createElement(PeopleMonthScreen));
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

function pressable(r: ReactTestRenderer, label: string | RegExp): ReactTestInstance {
  const found = r.root.findAll(
    (n) =>
      typeof n.type !== 'string' &&
      typeof n.props.onPress === 'function' &&
      typeof n.props.accessibilityLabel === 'string' &&
      (typeof label === 'string'
        ? n.props.accessibilityLabel === label
        : label.test(n.props.accessibilityLabel)),
  );
  if (!found.length) throw new Error(`No pressable ${label}`);
  return found[0];
}

function press(r: ReactTestRenderer, label: string | RegExp) {
  act(() => pressable(r, label).props.onPress());
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockPush.mockClear();
  mockParams = {};
  useSettingsStore.setState({ language: 'en' });
  usePeopleStore.setState({ hydrated: true, people: [areesh, bilal, settled, binned] });
});

afterEach(() => {
  act(() => {
    while (mounted.length) mounted.pop()!.unmount();
  });
  jest.useRealTimers();
});

describe('one person for a month', () => {
  it('shows opening, received, given and the balance now for the current month', () => {
    const r = renderMonth({ personId: 'areesh' });
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Areesh's monthly summary",
        'December 2026',
        'Balance now',
        '- Rs. 100',
        'You owe Areesh',
      ]),
    );
    expect(labels(r)).toEqual(
      expect.arrayContaining([
        'Previous balance, You owe Rs. 500',
        'Received in December, Rs. 300',
        'Given in December, Rs. 700',
      ]),
    );
  });

  it('lists only that month, newest first, with running balances over all entries', () => {
    const shown = texts(renderMonth({ personId: 'areesh' }));
    expect(shown.indexOf('dec-got')).toBeGreaterThan(-1);
    expect(shown.indexOf('dec-got')).toBeLessThan(shown.indexOf('dec-gave'));
    expect(shown).not.toContain('nov-got');
    expect(shown).not.toContain('oct-gave');
    expect(shown).toContain('Bal Rs. 100');
    expect(shown).toContain('Bal Rs. 200');
  });

  it('labels a past month as the balance at its end and blocks future months', () => {
    const r = renderMonth({ personId: 'areesh' });
    expect(pressable(r, 'Next month').props.disabled).toBe(true);
    press(r, 'Previous month');
    expect(texts(r)).toEqual(
      expect.arrayContaining(['November 2026', 'Balance at end of November', '- Rs. 500']),
    );
    expect(texts(r)).not.toContain('Balance now');
    press(r, 'Next month');
    expect(texts(r)).toContain('Balance now');
    press(r, 'Next month');
    expect(texts(r)).toContain('December 2026');
  });

  it('shows an empty state and carries the balance when the month has no entries', () => {
    const r = renderMonth({ personId: 'bilal' });
    expect(texts(r)).toEqual(
      expect.arrayContaining(['No entries in December', '+ Rs. 900', 'Bilal owes you']),
    );
  });

  it('does not claim a present balance when entries are dated after this month', () => {
    usePeopleStore.setState({
      people: [{ ...areesh, entries: [entry('jan', '2027-01-02', 'gave', 5000), ...areesh.entries] }],
    });
    const r = renderMonth({ personId: 'areesh' });
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'Balance at end of December',
        'Entries dated after December are not included.',
        '- Rs. 100',
      ]),
    );
    expect(texts(r)).not.toContain('Balance now');
    expect(texts(r)).not.toContain('jan');
  });

  it('treats missing and binned people like the person page', () => {
    for (const personId of ['nobody', 'binned']) {
      const r = renderMonth({ personId });
      expect(texts(r)).toEqual(['This person no longer exists.']);
    }
  });

  it('waits for the store before calling a person missing', () => {
    usePeopleStore.setState({ hydrated: false, people: [] });
    const r = renderMonth({ personId: 'areesh' });
    expect(r.root.findAll((n) => n.props.testID === 'skeleton-person').length).toBeGreaterThan(0);
    expect(texts(r)).not.toContain('This person no longer exists.');
  });

  it('renders in Roman Urdu', () => {
    useSettingsStore.setState({ language: 'ur' });
    const r = renderMonth({ personId: 'areesh', month: '1' });
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Pichla baqi', 'November mein mile', 'November ke aakhir ka balance']),
    );
    expect(labels(r)).toContain('Pichla baqi, Aap ko milne hain Rs. 2,000');
  });
});

describe('everyone for a month', () => {
  it('totals the month and lists active or unsettled people only', () => {
    const r = renderMonth();
    expect(labels(r)).toEqual(
      expect.arrayContaining([
        'Received in December, Rs. 300',
        'Given in December, Rs. 700',
        'You owe Areesh Rs. 100. Received Rs. 300\nGiven Rs. 700',
        'Bilal owes you Rs. 900. Received Rs. 0\nGiven Rs. 0',
      ]),
    );
    expect(texts(r)).toContain('Balance now');
    expect(texts(r)).not.toContain('Sana');
    expect(texts(r)).not.toContain('Binned');
  });

  it('opens a person on the selected month', () => {
    const r = renderMonth();
    press(r, 'Previous month');
    expect(texts(r)).toContain('Balance at end of November');
    press(r, /^You owe Areesh/);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/people-month',
      params: { personId: 'areesh', month: '1' },
    });
    expect(texts(renderMonth({ personId: 'areesh', month: '1' }))).toContain('November 2026');
  });

  it('shows an empty state when nobody has activity or a balance', () => {
    usePeopleStore.setState({ people: [settled] });
    expect(texts(renderMonth())).toContain('No entries in December');
  });

  it('marks the balances as month end when anyone has later entries', () => {
    usePeopleStore.setState({
      people: [areesh, { ...bilal, entries: [entry('jan', '2027-01-02', 'gave', 1)] }],
    });
    const shown = texts(renderMonth());
    expect(shown).toContain('Balance at end of December');
    expect(shown).toContain('Entries dated after December are not included.');
  });
});

describe('entry points', () => {
  it('opens the month from the person summary card', () => {
    mockParams = { id: 'areesh' };
    const r = render(createElement(PersonDetail));
    const card = r.root.findAll(
      (n) => n.props.testID === 'person-summary' && typeof n.props.onPress === 'function',
    )[0];
    const button = card.findAll((n) => n.props.accessibilityRole === 'button')[0];
    expect(button.props.accessibilityLabel).toMatch(/^You owe Areesh/);
    expect(button.props.accessibilityHint).toBe('Opens the monthly summary');
    expect(button.props.accessibilityLabel).toContain('Monthly summary');
    expect(texts(r)).toContain('Monthly summary');
    act(() => card.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/people-month',
      params: { personId: 'areesh' },
    });
  });

  it('opens everyone from the People tab', () => {
    const r = render(createElement(PeopleTab));
    press(r, 'Monthly summary');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/people-month', params: {} });
  });

  it('labels both entry points in Roman Urdu', () => {
    useSettingsStore.setState({ language: 'ur' });
    const tab = render(createElement(PeopleTab));
    press(tab, 'Mahine ka hisaab');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/people-month', params: {} });

    mockParams = { id: 'areesh' };
    const detail = render(createElement(PersonDetail));
    expect(texts(detail)).toContain('Mahine ka hisaab');
    const hints = detail.root.findAll(
      (n) => n.props.accessibilityHint === 'Mahine ka hisaab kholta hai',
    );
    expect(hints.length).toBeGreaterThan(0);
  });

  it('keeps SummaryCard static without an action', () => {
    const r = render(
      createElement(SummaryCard, { testID: 'plain', eyebrow: 'A', value: '1' }),
    );
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'button')).toHaveLength(0);
  });
});

describe('month view helpers', () => {
  it('parses the month offset defensively', () => {
    expect([undefined, '2', '-3', 'abc', '1.7'].map(parseMonthOffset)).toEqual([
      0, 2, 0, 0, 1,
    ]);
  });

  it('omits defaults from the route', () => {
    expect(peopleMonthRoute().params).toEqual({});
    expect(peopleMonthRoute({ personId: 'a', offset: 3 }).params).toEqual({
      personId: 'a',
      month: '3',
    });
  });

  it('only annotates the current month when later entries exist', () => {
    expect(closingWords(0, false, 'en')).toEqual({ label: 'Balance now' });
    expect(closingWords(1, true, 'en').note).toBeUndefined();
    expect(closingWords(1, false, 'en').label).toBe('Balance at end of November');
  });
});
