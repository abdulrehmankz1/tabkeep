import { createElement } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: unknown) => mockSafePush(href),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../components/TimePickerSheet', () => ({ TimePickerSheet: () => null }));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));

import AddTransaction from '../../app/add-transaction';
import TransferScreen from '../../app/transfer';
import { AccountActivityList, AccountPickerChip } from '../components/accounts';
import { DateTimeChips } from '../components/composer/DateTimeChips';
import { NoteField } from '../components/composer/NoteField';
import { useFinanceBin } from '../components/bin/FinanceBin';
import { groupEntriesByMonth } from '../components/people/personStats';
import { PersonTimeline } from '../components/people/PersonTimeline';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import { t } from '../i18n';
import { accountActivity, groupActivityByDay } from '../lib/accountActivity';
import type { AccountItem, TransferItem } from '../lib/accountBalance';
import { movementSides } from '../lib/entryMovement';
import { selectBalanceInputs } from '../store/financeSelectors';
import { useAccountsStore } from '../store/useAccountsStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { minTouchTarget } from '../theme';

const AT = new Date(2026, 0, 5, 13).getTime();
const mockAddEntry = jest.fn();
const mockUpdateEntry = jest.fn();

function account(id: string, name: string, over: Partial<AccountItem> = {}): AccountItem {
  return {
    id,
    name,
    kind: 'cash',
    icon: 'wallet',
    color: '#9DD08A',
    openingBalance: 0,
    balanceStartAt: 0,
    isDefault: false,
    archived: false,
    sortOrder: 0,
    createdAt: 0,
    ...over,
  } as AccountItem;
}

function transfer(
  id: string,
  sides: { fromAccountId: string; toAccountId: string },
  over: Partial<TransferItem> = {},
): TransferItem {
  return {
    id,
    ...sides,
    amount: 50_000,
    date: '2026-01-05',
    time: '1:00 PM',
    occurredAt: AT,
    createdAt: AT,
    ...over,
  };
}

const movement = (
  id: string,
  direction: 'gave' | 'received',
  accountId: string,
  over: Partial<TransferItem> = {},
  personId = 'p1',
) => transfer(id, movementSides(direction, accountId, personId), over);

function entry(id: string, over: Partial<PersonEntry> = {}): PersonEntry {
  return {
    id,
    amount: 50_000,
    direction: 'gave',
    note: 'Rent',
    date: '2026-01-05',
    time: '1:00 PM',
    occurredAt: AT,
    ...over,
  };
}

const AREESH: MockPerson = {
  id: 'p1',
  name: 'Areesh',
  entries: [entry('e1'), entry('e2', { direction: 'received', note: undefined })],
};
const CASH = account('cash', 'Cash', { isDefault: true });
const BANK = account('bank', 'Bank');

function seed({
  accounts = [CASH, BANK],
  transfers = [],
  people = [AREESH],
  expenses = [],
}: {
  accounts?: AccountItem[];
  transfers?: TransferItem[];
  people?: MockPerson[];
  expenses?: { id: string }[];
} = {}) {
  useAccountsStore.setState({ accounts, transfers, links: new Map(), hydrated: true });
  useExpensesStore.setState({ expenses } as never);
  useIncomeStore.setState({ incomes: [] });
  usePeopleStore.setState({
    people,
    hydrated: true,
    addEntry: mockAddEntry,
    updateEntry: mockUpdateEntry,
  });
}

const mounted: ReactTestRenderer[] = [];

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

function composer(params: Record<string, string>) {
  mockParams = { personId: 'p1', ...params };
  return render(createElement(AddTransaction));
}

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const byTestId = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');

function pressWhere(r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!node) throw new Error('No matching pressable');
  return act(async () => {
    await node.props.onPress();
  });
}
const pressId = (r: ReactTestRenderer, id: string) => pressWhere(r, (n) => n.props.testID === id);
const pick = async (r: ReactTestRenderer, optionId: string) => {
  await pressId(r, 'entry-account-chip');
  await pressId(r, optionId);
};
const save = (r: ReactTestRenderer) =>
  pressWhere(r, (n) => /^(Save|.*save karein)/.test(String(n.props.accessibilityLabel)));
const chip = (r: ReactTestRenderer): string =>
  byTestId(r, 'entry-account-chip')[0].props.accessibilityLabel;
const chipFor = (value: string) => t('accounts.picker.a11y', { name: value });
const added = () => mockAddEntry.mock.calls[0][1];
const patched = () => mockUpdateEntry.mock.calls[0][2];

beforeEach(() => {
  jest.clearAllMocks();
  mockAddEntry.mockResolvedValue(undefined);
  mockUpdateEntry.mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
    useSettingsStore.setState({ language: 'en' });
  });
});

describe('account chip on a new entry', () => {
  it('preselects the default account and saves it', async () => {
    seed();
    const r = composer({ direction: 'gave', amount: '50000' });
    expect(chip(r)).toBe(chipFor('From Cash'));
    await save(r);
    expect(added()).toMatchObject({ direction: 'gave', accountId: 'cash' });
  });

  it('follows the direction in its label', async () => {
    seed();
    const r = composer({ direction: 'received', amount: '50000' });
    expect(chip(r)).toBe(chipFor('Into Cash'));
    await pressWhere(r, (n) => n.props.accessibilityLabel === t('expenses.tx.gave'));
    expect(chip(r)).toBe(chipFor('From Cash'));
  });

  it('preselects the account of the latest recorded entry', () => {
    seed({
      transfers: [
        movement('old', 'gave', 'cash', { createdAt: 1 }),
        movement('new', 'received', 'bank', { createdAt: 2 }),
        movement('binned', 'gave', 'cash', { createdAt: 3, deletedAt: 4 }),
        transfer('plain', { fromAccountId: 'cash', toAccountId: 'bank' }, { createdAt: 5 }),
      ],
    });
    expect(chip(composer({ direction: 'gave' }))).toBe(chipFor('From Bank'));
  });

  it('never preselects an archived or binned account', () => {
    seed({
      accounts: [CASH, { ...BANK, archived: true }, account('old', 'Old', { deletedAt: 1 })],
      transfers: [movement('a', 'gave', 'bank'), movement('b', 'gave', 'old')],
    });
    expect(chip(composer({ direction: 'gave' }))).toBe(chipFor('From Cash'));
  });

  it('starts without an account when none can be used', async () => {
    seed({ accounts: [{ ...CASH, archived: true }] });
    const r = composer({ direction: 'gave', amount: '50000' });
    expect(chip(r)).toBe(chipFor(t('expenses.tx.account.none')));
    await save(r);
    expect(added().accountId).toBeUndefined();
  });

  it('saves a picked account', async () => {
    seed();
    const r = composer({ direction: 'received', amount: '50000' });
    await pick(r, 'account-option-bank');
    expect(chip(r)).toBe(chipFor('Into Bank'));
    await save(r);
    expect(added()).toMatchObject({ direction: 'received', accountId: 'bank' });
  });

  it('can leave the account out', async () => {
    seed();
    const r = composer({ direction: 'gave', amount: '50000' });
    await pick(r, 'account-option-none');
    expect(chip(r)).toBe(chipFor(t('expenses.tx.account.none')));
    expect(byTestId(r, 'account-option-cash')).toHaveLength(0);
    await pressId(r, 'entry-account-chip');
    expect(byTestId(r, 'account-option-none')[0].props.accessibilityState.selected).toBe(true);
    await save(r);
    expect(added().accountId).toBeNull();
  });

  it('reads naturally in Roman Urdu', () => {
    useSettingsStore.setState({ language: 'ur' });
    seed();
    expect(chip(composer({ direction: 'gave' }))).toBe(chipFor('Cash se'));
    expect(chip(composer({ direction: 'received' }))).toBe(chipFor('Cash mein'));
  });
});

describe('account chip placement', () => {
  const LONG_NAME = 'Meezan Bank Savings Karachi 12';

  it.each([
    ['new', { direction: 'gave', amount: '50000' }],
    ['edited', { entryId: 'e1' }],
  ])('stays outside the scrolling fields of a %s entry', (_state, params) => {
    seed({
      accounts: [{ ...CASH, name: LONG_NAME }],
      transfers: [movement('e1', 'gave', 'cash')],
    });
    const r = composer(params as Record<string, string>);
    const fields = r.root.findByType(ScrollView);
    expect(fields.findAllByType(NoteField)).toHaveLength(1);
    expect(fields.findAllByType(DateTimeChips)).toHaveLength(1);
    expect(fields.findAll((n) => n.props.testID === 'entry-account-chip')).toHaveLength(0);
    expect(byTestId(r, 'entry-account-chip')).toHaveLength(1);
  });

  it('shrinks a long name instead of the close button, title or touch target', () => {
    seed({ accounts: [{ ...CASH, name: LONG_NAME }], transfers: [movement('e1', 'gave', 'cash')] });
    const r = composer({ entryId: 'e1' });
    const chipStyle = StyleSheet.flatten(byTestId(r, 'entry-account-chip')[0].props.style);
    expect(chipStyle.flexShrink).toBe(1);
    expect(chipStyle.minHeight).toBeGreaterThanOrEqual(minTouchTarget);
    const label = r.root.findAll(
      (n) => n.type === Text && n.props.children === `From ${LONG_NAME}`,
    )[0];
    expect(label.props.numberOfLines).toBe(1);
    const title = r.root.findAll(
      (n) => n.type === Text && n.props.children === t('expenses.tx.editTitle'),
    )[0];
    expect(StyleSheet.flatten(title.props.style).flexShrink).toBe(0);
  });
});

describe('an entry dated before the account starts', () => {
  const START = new Date(2026, 0, 10, 9).getTime();
  const STARTED = { ...CASH, balanceStartAt: START };
  const none = () => chipFor(t('expenses.tx.account.none'));
  const setDate = (r: ReactTestRenderer, at: number) =>
    act(() => r.root.findByType(DateTimeChips).props.onChange(new Date(at)));

  it('defaults to no account and back again as the date changes', async () => {
    seed({ accounts: [STARTED, BANK] });
    const r = composer({ direction: 'gave', amount: '50000' });
    expect(chip(r)).toBe(chipFor('From Cash'));
    setDate(r, START);
    expect(chip(r)).toBe(chipFor('From Cash'));
    setDate(r, START - 1);
    expect(chip(r)).toBe(none());
    await save(r);
    expect(added().accountId).toBeUndefined();
  });

  it('applies to the last used account too', () => {
    seed({
      accounts: [CASH, { ...BANK, balanceStartAt: START }],
      transfers: [movement('old', 'gave', 'bank')],
    });
    const r = composer({ direction: 'received' });
    expect(chip(r)).toBe(chipFor('Into Bank'));
    setDate(r, START - 1);
    expect(chip(r)).toBe(none());
  });

  it.each([
    ['before', true],
    ['after', false],
  ])('keeps an account picked %s the date changes', async (_when, pickFirst) => {
    seed({ accounts: [STARTED] });
    const r = composer({ direction: 'gave', amount: '50000' });
    if (pickFirst) await pick(r, 'account-option-cash');
    setDate(r, START - 1);
    if (!pickFirst) await pick(r, 'account-option-cash');
    expect(chip(r)).toBe(chipFor('From Cash'));
    await save(r);
    expect(added().accountId).toBe('cash');
  });

  it('leaves the stored account of an existing entry alone', async () => {
    seed({ accounts: [STARTED], transfers: [movement('e1', 'gave', 'cash')] });
    const r = composer({ entryId: 'e1' });
    setDate(r, START - 1);
    expect(chip(r)).toBe(chipFor('From Cash'));
    await save(r);
    expect(patched().accountId).toBeUndefined();
  });
});

describe('account chip when editing', () => {
  const edit = (entryId = 'e1') => composer({ entryId });

  it('shows the stored account and leaves it alone', async () => {
    seed({ transfers: [movement('e1', 'gave', 'bank')] });
    const r = edit();
    expect(chip(r)).toBe(chipFor('From Bank'));
    await save(r);
    expect(mockUpdateEntry).toHaveBeenCalledTimes(1);
    expect(patched().accountId).toBeUndefined();
  });

  it('leaves an old entry without an account', async () => {
    seed({ transfers: [movement('e2', 'received', 'bank')] });
    const r = edit();
    expect(chip(r)).toBe(chipFor(t('expenses.tx.account.none')));
    await save(r);
    expect(patched().accountId).toBeUndefined();
  });

  it('records an account on an old entry', async () => {
    seed();
    const r = edit();
    await pick(r, 'account-option-cash');
    await save(r);
    expect(patched().accountId).toBe('cash');
  });

  it('removes the account', async () => {
    seed({ transfers: [movement('e1', 'gave', 'bank')] });
    const r = edit();
    await pick(r, 'account-option-none');
    await save(r);
    expect(patched().accountId).toBeNull();
  });

  it('sends nothing when the stored account is picked again', async () => {
    seed({ transfers: [movement('e1', 'gave', 'bank')] });
    const r = edit();
    await pick(r, 'account-option-none');
    await pick(r, 'account-option-bank');
    await save(r);
    expect(patched().accountId).toBeUndefined();
  });

  it.each([
    ['archived', [CASH, { ...BANK, archived: true }], 'Bank'],
    ['binned', [CASH, { ...BANK, deletedAt: 1 }], 'Bank'],
    ['permanently deleted', [CASH], t('accounts.activity.deletedAccount')],
  ])('keeps a stored %s account without offering it', async (_state, accounts, name) => {
    seed({ accounts, transfers: [movement('e1', 'gave', 'bank')] });
    const r = edit();
    expect(chip(r)).toBe(chipFor(`From ${name}`));
    await pressId(r, 'entry-account-chip');
    expect(byTestId(r, 'account-option-cash')).toHaveLength(1);
    expect(byTestId(r, 'account-option-bank')).toHaveLength(0);
    expect(byTestId(r, 'account-option-none')[0].props.accessibilityState.selected).toBe(false);
    await save(r);
    expect(patched().accountId).toBeUndefined();
  });

  it('offers no account on an entry that comes from an expense', async () => {
    seed({ expenses: [{ id: 'e1' }] });
    const r = edit();
    expect(byTestId(r, 'entry-account-chip')).toHaveLength(0);
    await save(r);
    expect(patched().accountId).toBeUndefined();
  });
});

describe('generic account picker', () => {
  it('offers no clear option unless asked', async () => {
    seed();
    const r = render(
      createElement(AccountPickerChip, { value: 'cash', onChange: () => undefined }),
    );
    expect(byTestId(r, 'account-picker-chip')[0].props.accessibilityLabel).toBe(chipFor('Cash'));
    await pressId(r, 'account-picker-chip');
    expect(byTestId(r, 'account-option-none')).toHaveLength(0);
  });
});

describe('account on the person timeline', () => {
  const timeline = () =>
    render(
      createElement(PersonTimeline, {
        groups: groupEntriesByMonth(AREESH.entries, 'en'),
        personId: 'p1',
        todayKey: '2026-01-06',
      }),
    );

  it('names the account by direction, also to screen readers', () => {
    seed({ transfers: [movement('e1', 'gave', 'cash'), movement('e2', 'received', 'bank')] });
    const r = timeline();
    expect(texts(r)).toEqual(expect.arrayContaining(['from Cash', 'into Bank']));
    const labels = r.root.findAll((n) => n.props.accessibilityHint === t('people.entry.openA11y'));
    expect(labels.some((n) => n.props.accessibilityLabel.includes(', Rent, from Cash'))).toBe(true);
  });

  it('shows nothing for entries without an account', () => {
    seed({ transfers: [movement('e1', 'gave', 'cash', { deletedAt: 1 })] });
    const r = timeline();
    expect(byTestId(r, 'entry-account-e1')).toHaveLength(0);
    expect(byTestId(r, 'entry-account-e2')).toHaveLength(0);
  });
});

describe('entry money in the account activity', () => {
  function activity(accountId: string) {
    const days = groupActivityByDay(
      accountActivity(accountId, {
        ...selectBalanceInputs(),
        expenses: useExpensesStore.getState().expenses,
      }),
    );
    const accounts = useAccountsStore.getState().accounts;
    return render(createElement(AccountActivityList, { days, accounts }));
  }
  const row = (r: ReactTestRenderer, title: string) =>
    r.root.findAll((n) => String(n.props.accessibilityLabel).startsWith(`${title}, `))[0];

  it.each([
    ['e1', 'gave', 'To Areesh'],
    ['e2', 'received', 'From Areesh'],
  ] as const)('opens entry %s for editing', async (id, direction, title) => {
    seed({ transfers: [movement(id, direction, 'cash')] });
    const r = activity('cash');
    expect(texts(r)).toContain(title);
    await pressWhere(r, (n) => String(n.props.accessibilityLabel).startsWith(title));
    expect(mockSafePush).toHaveBeenCalledWith(`/add-transaction?personId=p1&entryId=${id}`);
  });

  it.each([
    ['binned', [{ ...AREESH, deletedAt: 1 }], 'To Areesh'],
    ['deleted', [], `To ${t('expenses.payer.deleted')}`],
  ])('only shows the movement of a %s person', (_state, people, title) => {
    seed({ people, transfers: [movement('e1', 'gave', 'cash')] });
    const r = activity('cash');
    expect(texts(r)).toContain(title);
    expect(row(r, title).props.onPress).toBeUndefined();
  });

  it('still opens the transfer form for an ordinary transfer', async () => {
    seed({ transfers: [transfer('x', { fromAccountId: 'cash', toAccountId: 'bank' })] });
    const r = activity('cash');
    await pressWhere(r, (n) => String(n.props.accessibilityLabel).startsWith('To Bank'));
    expect(mockSafePush).toHaveBeenCalledWith('/transfer?id=x');
  });
});

describe('ordinary transfer surfaces', () => {
  const missing = () => t('accounts.transferForm.missing');

  it('the transfer form refuses the movement of an entry', () => {
    seed({
      transfers: [
        movement('e1', 'gave', 'cash'),
        transfer('x', { fromAccountId: 'cash', toAccountId: 'bank' }),
      ],
    });
    mockParams = { id: 'e1' };
    expect(texts(render(createElement(TransferScreen)))).toContain(missing());
    mockParams = { id: 'x' };
    expect(texts(render(createElement(TransferScreen)))).not.toContain(missing());
  });

  it('the bin lists ordinary transfers only', () => {
    seed({
      transfers: [
        movement('e1', 'gave', 'cash', { deletedAt: 1 }),
        transfer('x', { fromAccountId: 'cash', toAccountId: 'bank' }, { deletedAt: 1 }),
      ],
    });
    let bin!: ReturnType<typeof useFinanceBin>;
    render(
      createElement(() => {
        bin = useFinanceBin();
        return null;
      }),
    );
    expect(bin.transfers.map((x) => x.id)).toEqual(['x']);
    expect(bin.count).toBe(1);
  });
});
