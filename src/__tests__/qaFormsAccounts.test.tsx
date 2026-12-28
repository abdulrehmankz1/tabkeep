import { createElement } from 'react';
import { Text } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockSafePush = jest.fn();
const mockSafeBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: (href: string) => mockSafePush(href),
  safeBack: () => mockSafeBack(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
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
jest.mock('react-native-calendars', () => ({
  Calendar: () => null,
  LocaleConfig: { locales: {} },
}));
jest.mock('../components/ExpressionAmount', () => ({ ExpressionAmount: () => null }));
jest.mock('../components/skeleton/useScreenStatus', () => ({
  useScreenStatus: () => ({ status: 'success', retry: jest.fn() }),
}));

import AccountDetail from '../../app/account/[id]';
import Accounts from '../../app/accounts';
import AddAccount from '../../app/add-account';
import TransferScreen from '../../app/transfer';
import { AmountKeypadSheet } from '../components/accounts/AmountKeypadSheet';
import { t } from '../i18n';
import type { AccountItem, TransferItem } from '../lib/accountBalance';
import { ACCOUNT_NAME_MAX_LENGTH, validateAccountName } from '../lib/accountMeta';
import { useAccountsStore } from '../store/useAccountsStore';
import { useDialogStore } from '../store/useDialogStore';
import { useExpensesStore } from '../store/useExpensesStore';
import { useGoalsStore } from '../store/useGoalsStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSnackbarStore } from '../store/useSnackbarStore';

const NOW = new Date(2026, 5, 15, 12, 0).getTime();
const DAY = 86_400_000;

function account(over: Partial<AccountItem> = {}): AccountItem {
  return {
    id: 'primary',
    name: 'Primary',
    kind: 'cash',
    icon: 'wallet',
    color: '#A9B0A8',
    openingBalance: 10_000,
    balanceStartAt: NOW - 30 * DAY,
    isDefault: true,
    archived: false,
    sortOrder: 0,
    createdAt: NOW - 30 * DAY,
    ...over,
  };
}

const savings = account({
  id: 'savings',
  name: 'Savings',
  kind: 'savings',
  icon: 'lock',
  color: '#E3B35E',
  openingBalance: 50_000,
  isDefault: false,
  sortOrder: 1,
});
const old = account({ id: 'old', name: 'Old', archived: true, isDefault: false, sortOrder: 2 });

function transfer(over: Partial<TransferItem> = {}): TransferItem {
  return {
    id: 't1',
    fromAccountId: 'primary',
    toAccountId: 'savings',
    amount: 5_000,
    date: '2026-06-14',
    time: '10:00 AM',
    occurredAt: NOW - DAY,
    createdAt: NOW - DAY,
    ...over,
  };
}

const mockAddAccount = jest.fn();
const mockUpdateAccount = jest.fn();
const mockAddTransfer = jest.fn();
const mockUpdateTransfer = jest.fn();
const mockMoveTransferToBin = jest.fn();
const mockRestoreTransfer = jest.fn();

function seed(accounts: AccountItem[] = [account(), savings, old], transfers = [transfer()]) {
  useAccountsStore.setState({
    accounts,
    transfers,
    links: new Map(),
    hydrated: true,
    addAccount: mockAddAccount,
    updateAccount: mockUpdateAccount,
    addTransfer: mockAddTransfer,
    updateTransfer: mockUpdateTransfer,
    moveTransferToBin: mockMoveTransferToBin,
    restoreTransfer: mockRestoreTransfer,
  });
  useIncomeStore.setState({ incomes: [] });
  useGoalsStore.setState({ goals: [], entries: [] });
  useExpensesStore.setState({ expenses: [] } as never);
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

function byTestId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
}

function pressable(r: ReactTestRenderer, label: string): ReactTestInstance {
  return r.root.find(
    (n: ReactTestInstance) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      typeof n.type !== 'string',
  );
}

function press(r: ReactTestRenderer, label: string) {
  const node = pressable(r, label);
  act(() => {
    node.props.onPress();
  });
}

function pressId(r: ReactTestRenderer, id: string) {
  const node = r.root.find(
    (n) => n.props.testID === id && typeof n.props.onPress === 'function',
  );
  act(() => {
    node.props.onPress();
  });
}

async function pressIdAsync(r: ReactTestRenderer, id: string, times = 1) {
  const node = r.root.find(
    (n) => n.props.testID === id && typeof n.props.onPress === 'function',
  );
  await act(async () => {
    const calls = [];
    for (let i = 0; i < times; i++) calls.push(node.props.onPress());
    await Promise.all(calls);
  });
}

function input(r: ReactTestRenderer, label: string): ReactTestInstance {
  return r.root.find(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function',
  );
}

function typeInto(r: ReactTestRenderer, label: string, value: string) {
  const node = input(r, label);
  act(() => {
    node.props.onChangeText(value);
  });
}

function typeAmount(r: ReactTestRenderer, keys: string[]) {
  for (const k of keys) press(r, k);
}

function disabled(r: ReactTestRenderer, id: string): boolean {
  return !!byTestId(r, id)[0].props.accessibilityState?.disabled;
}

beforeEach(() => {
  for (const m of [
    mockSafePush,
    mockSafeBack,
    mockAddAccount,
    mockUpdateAccount,
    mockAddTransfer,
    mockUpdateTransfer,
    mockMoveTransferToBin,
    mockRestoreTransfer,
  ])
    m.mockReset();
  mockAddAccount.mockResolvedValue('new');
  mockUpdateAccount.mockResolvedValue(undefined);
  mockAddTransfer.mockResolvedValue('new-t');
  mockUpdateTransfer.mockResolvedValue(undefined);
  mockMoveTransferToBin.mockResolvedValue(undefined);
  mockRestoreTransfer.mockResolvedValue(undefined);
  mockParams = {};
  useSettingsStore.setState({ language: 'en' });
  useDialogStore.setState({ visible: false });
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
});

const NAME = () => t('accounts.form.nameA11y');
const SAVE = 'account-save';

describe('add account: name edge cases', () => {
  it('blocks a blank or whitespace-only name and shows the empty error only after Save', () => {
    seed();
    const r = render(createElement(AddAccount));
    expect(texts(r)).not.toContain(t('accounts.form.error.empty'));
    typeInto(r, NAME(), '     ');
    expect(texts(r)).not.toContain(t('accounts.form.error.empty'));
    pressId(r, SAVE);
    expect(mockAddAccount).not.toHaveBeenCalled();
    expect(texts(r)).toContain(t('accounts.form.error.empty'));
  });

  it('clears the error as soon as the name becomes valid', () => {
    seed();
    const r = render(createElement(AddAccount));
    pressId(r, SAVE);
    expect(texts(r)).toContain(t('accounts.form.error.empty'));
    typeInto(r, NAME(), 'Meezan');
    expect(texts(r)).not.toContain(t('accounts.form.error.empty'));
  });

  it('trims and collapses spaces before saving', async () => {
    seed();
    const r = render(createElement(AddAccount));
    typeInto(r, NAME(), '   Meezan    Bank   ');
    await pressIdAsync(r, SAVE);
    expect(mockAddAccount).toHaveBeenCalledWith(expect.objectContaining({ name: 'Meezan Bank' }));
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
  });

  it('flags case-insensitive and padded duplicates live and refuses to save', async () => {
    seed();
    const r = render(createElement(AddAccount));
    for (const dup of ['primary', 'PRIMARY', '  sAvInGs  ', 'Primary ']) {
      typeInto(r, NAME(), dup);
      expect(texts(r)).toContain(t('accounts.form.error.duplicate'));
      await pressIdAsync(r, SAVE);
    }
    expect(mockAddAccount).not.toHaveBeenCalled();
  });

  it('treats archived names as taken but frees names of accounts in the bin', () => {
    const binned = account({ id: 'gone', name: 'Gone', isDefault: false, deletedAt: NOW });
    expect(validateAccountName('old', [account(), old, binned])).toBe('duplicate');
    expect(validateAccountName('gone', [account(), old, binned])).toBeNull();
  });

  it('accepts emoji names and counts emoji as single characters', async () => {
    seed();
    const r = render(createElement(AddAccount));
    const emoji = '💰'.repeat(ACCOUNT_NAME_MAX_LENGTH);
    typeInto(r, NAME(), emoji);
    expect(texts(r)).not.toContain(
      t('accounts.form.error.tooLong', { max: ACCOUNT_NAME_MAX_LENGTH }),
    );
    expect(input(r, NAME()).props.maxLength).toBeGreaterThanOrEqual(emoji.length);
    await pressIdAsync(r, SAVE);
    expect(mockAddAccount).toHaveBeenCalledWith(expect.objectContaining({ name: emoji }));
  });

  it('rejects a 200-character pasted name with a visible error', async () => {
    seed();
    const r = render(createElement(AddAccount));
    typeInto(r, NAME(), 'x'.repeat(200));
    expect(texts(r)).toContain(t('accounts.form.error.tooLong', { max: ACCOUNT_NAME_MAX_LENGTH }));
    await pressIdAsync(r, SAVE);
    expect(mockAddAccount).not.toHaveBeenCalled();
    typeInto(r, NAME(), 'x'.repeat(ACCOUNT_NAME_MAX_LENGTH));
    expect(texts(r)).not.toContain(
      t('accounts.form.error.tooLong', { max: ACCOUNT_NAME_MAX_LENGTH }),
    );
  });

  it('a double-tap on Save creates exactly one account', async () => {
    seed();
    let resolve!: (id: string) => void;
    mockAddAccount.mockReturnValue(new Promise<string>((res) => (resolve = res)));
    const r = render(createElement(AddAccount));
    typeInto(r, NAME(), 'Wallet two');
    const save = r.root.find((n) => n.props.testID === SAVE && typeof n.props.onPress === 'function');
    act(() => {
      save.props.onPress();
      save.props.onPress();
    });
    expect(byTestId(r, SAVE)[0].props.accessibilityState).toEqual(
      expect.objectContaining({ busy: true }),
    );
    await act(async () => {
      resolve('new');
    });
    expect(mockAddAccount).toHaveBeenCalledTimes(1);
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
  });

  it('a failed save shows an error and lets the user try again', async () => {
    seed();
    mockAddAccount.mockRejectedValueOnce(new Error('Too many accounts.'));
    const show = jest.spyOn(useDialogStore.getState(), 'show');
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = render(createElement(AddAccount));
    typeInto(r, NAME(), 'Extra');
    await pressIdAsync(r, SAVE);
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title: t('accounts.form.tooMany') }),
    );
    expect(mockSafeBack).not.toHaveBeenCalled();
    await pressIdAsync(r, SAVE);
    expect(mockAddAccount).toHaveBeenCalledTimes(2);
    show.mockRestore();
    errorSpy.mockRestore();
  });

  it('closing the form does not save anything', () => {
    seed();
    const r = render(createElement(AddAccount));
    typeInto(r, NAME(), 'Draft');
    press(r, t('accounts.form.close'));
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
    expect(mockAddAccount).not.toHaveBeenCalled();
  });
});

describe('edit account', () => {
  it('prefills the saved values and allows re-casing its own name', async () => {
    seed();
    mockParams = { id: 'savings' };
    const r = render(createElement(AddAccount));
    expect(input(r, NAME()).props.value).toBe('Savings');
    expect(texts(r)).toContain(t('accounts.form.editTitle'));
    expect(pressable(r, t('accounts.form.saveChanges'))).toBeTruthy();
    expect(byTestId(r, 'account-kind-savings')[0].props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true }),
    );
    expect(byTestId(r, 'account-suggest-cash')).toHaveLength(0);
    typeInto(r, NAME(), 'SAVINGS');
    expect(texts(r)).not.toContain(t('accounts.form.error.duplicate'));
    await pressIdAsync(r, SAVE);
    expect(mockUpdateAccount).toHaveBeenCalledWith(
      'savings',
      expect.not.objectContaining({ balanceStartAt: expect.anything() }),
    );
    expect(mockUpdateAccount.mock.calls[0][1]).toEqual(
      expect.objectContaining({ name: 'SAVINGS', kind: 'savings', openingBalance: 50_000 }),
    );
  });

  it('refuses to rename onto another account', async () => {
    seed();
    mockParams = { id: 'savings' };
    const r = render(createElement(AddAccount));
    typeInto(r, NAME(), ' primary');
    expect(texts(r)).toContain(t('accounts.form.error.duplicate'));
    await pressIdAsync(r, SAVE);
    expect(mockUpdateAccount).not.toHaveBeenCalled();
  });

  it('falls back to a blank add form when the id is unknown or in the bin', () => {
    seed([account(), account({ id: 'gone', name: 'Gone', isDefault: false, deletedAt: NOW })]);
    mockParams = { id: 'gone' };
    const r = render(createElement(AddAccount));
    expect(input(r, NAME()).props.value).toBe('');
    expect(texts(r)).toContain(t('accounts.form.newTitle'));
  });
});

describe('opening balance keypad', () => {
  it('ignores Done on a broken sum and reads an empty or zero amount as 0', () => {
    const onDone = jest.fn();
    const r = render(
      createElement(AmountKeypadSheet, {
        visible: true,
        title: 'Opening',
        expression: '',
        onDone,
        onClose: () => undefined,
      }),
    );
    typeAmount(r, ['5', t('keypad.divide'), '0']);
    press(r, t('accounts.form.done'));
    expect(onDone).not.toHaveBeenCalled();
    const backspace = pressable(r, t('keypad.back'));
    act(() => {
      backspace.props.onLongPress();
    });
    press(r, t('accounts.form.done'));
    expect(onDone).toHaveBeenLastCalledWith('', 0);
    typeAmount(r, ['0']);
    press(r, t('accounts.form.done'));
    expect(onDone).toHaveBeenLastCalledWith('0', 0);
  });

  it('keeps two decimals and rejects a subtraction below zero', () => {
    const onDone = jest.fn();
    const r = render(
      createElement(AmountKeypadSheet, {
        visible: true,
        title: 'Opening',
        expression: '',
        onDone,
        onClose: () => undefined,
      }),
    );
    typeAmount(r, ['1', '2', t('keypad.decimal'), '3', '4', '5']);
    press(r, t('accounts.form.done'));
    expect(onDone).toHaveBeenLastCalledWith('12.34', 1_234);
    typeAmount(r, [t('keypad.minus'), '2', '0']);
    onDone.mockClear();
    press(r, t('accounts.form.done'));
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('transfer form', () => {
  const SAVE_T = 'transfer-save';

  it('starts with a disabled Save and enables it only for a positive amount', () => {
    seed();
    const r = render(createElement(TransferScreen));
    expect(disabled(r, SAVE_T)).toBe(true);
    typeAmount(r, ['0']);
    expect(disabled(r, SAVE_T)).toBe(true);
    typeAmount(r, [t('keypad.decimal'), '0', '5']);
    expect(disabled(r, SAVE_T)).toBe(false);
  });

  it('blocks a transfer from an account to itself', async () => {
    seed();
    mockParams = { from: 'primary', to: 'primary' };
    const r = render(createElement(TransferScreen));
    typeAmount(r, ['5', '0']);
    expect(byTestId(r, 'transfer-same')).toHaveLength(1);
    expect(disabled(r, SAVE_T)).toBe(true);
    await pressIdAsync(r, SAVE_T);
    expect(mockAddTransfer).not.toHaveBeenCalled();
  });

  it('never offers the other side or archived accounts in the pickers', () => {
    seed();
    mockParams = { from: 'primary' };
    const r = render(createElement(TransferScreen));
    pressId(r, 'transfer-from');
    const options = r.root
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('account-option-'))
      .filter((n) => typeof n.type === 'string')
      .map((n) => n.props.testID);
    expect(options).not.toContain('account-option-savings');
    expect(options).not.toContain('account-option-old');
  });

  it('ignores an archived or unknown account passed in the link', () => {
    seed();
    mockParams = { from: 'old', to: 'nope' };
    const r = render(createElement(TransferScreen));
    const from = byTestId(r, 'transfer-from')[0];
    const to = byTestId(r, 'transfer-to')[0];
    expect(from.props.accessibilityLabel).toBe(t('accounts.picker.a11y', { name: 'Primary' }));
    expect(to.props.accessibilityLabel).toBe(t('accounts.picker.a11y', { name: 'Savings' }));
  });

  it('warns but still allows a transfer above the source balance', async () => {
    seed();
    mockParams = { from: 'primary' };
    const r = render(createElement(TransferScreen));
    typeAmount(r, ['5', '0']);
    expect(byTestId(r, 'transfer-warning')).toHaveLength(0);
    typeAmount(r, [t('keypad.decimal'), '0', '1']);
    expect(byTestId(r, 'transfer-warning')).toHaveLength(1);
    expect(disabled(r, SAVE_T)).toBe(false);
    await pressIdAsync(r, SAVE_T);
    expect(mockAddTransfer).toHaveBeenCalledWith(
      expect.objectContaining({ fromAccountId: 'primary', toAccountId: 'savings', amount: 5_001 }),
    );
  });

  it('swap flips the accounts and recomputes the warning', () => {
    seed();
    mockParams = { from: 'primary' };
    const r = render(createElement(TransferScreen));
    typeAmount(r, ['2', '0', '0']);
    expect(byTestId(r, 'transfer-warning')).toHaveLength(1);
    press(r, t('accounts.transferForm.swap'));
    expect(byTestId(r, 'transfer-warning')).toHaveLength(0);
  });

  it('a double-tap on Save creates exactly one transfer', async () => {
    seed();
    const r = render(createElement(TransferScreen));
    typeAmount(r, ['5']);
    await pressIdAsync(r, SAVE_T, 2);
    expect(mockAddTransfer).toHaveBeenCalledTimes(1);
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
  });

  it('trims the note and caps the typed amount', async () => {
    seed();
    const r = render(createElement(TransferScreen));
    for (let i = 0; i < 80; i++) press(r, '9');
    const label = byTestId(r, SAVE_T)[0].props.accessibilityLabel as string;
    expect(label.replace(/\D/g, '').length).toBeLessThanOrEqual(12);
    const back = pressable(r, t('keypad.back'));
    act(() => back.props.onLongPress());
    typeAmount(r, ['7']);
    typeInto(r, t('accounts.transferForm.noteA11y'), '   rent share   ');
    await pressIdAsync(r, SAVE_T);
    expect(mockAddTransfer).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 700, note: 'rent share' }),
    );
  });

  it('edit prefills the amount, accounts and note; close does not save', () => {
    seed(undefined, [transfer({ note: 'fees' })]);
    mockParams = { id: 't1' };
    const r = render(createElement(TransferScreen));
    expect(texts(r)).toContain(t('accounts.transferForm.editTitle'));
    expect(input(r, t('accounts.transferForm.noteA11y')).props.value).toBe('fees');
    expect(byTestId(r, 'transfer-from')[0].props.accessibilityLabel).toBe(
      t('accounts.picker.a11y', { name: 'Primary' }),
    );
    expect(disabled(r, SAVE_T)).toBe(false);
    expect(byTestId(r, 'transfer-warning')).toHaveLength(0);
    press(r, t('accounts.form.close'));
    expect(mockUpdateTransfer).not.toHaveBeenCalled();
    expect(mockAddTransfer).not.toHaveBeenCalled();
  });

  it('edit saves through updateTransfer with the same id', async () => {
    seed();
    mockParams = { id: 't1' };
    const r = render(createElement(TransferScreen));
    typeAmount(r, ['1']);
    await pressIdAsync(r, SAVE_T);
    expect(mockUpdateTransfer).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ amount: 50_100 }),
    );
    expect(mockAddTransfer).not.toHaveBeenCalled();
  });

  it('delete moves to the bin with an Undo that restores it', async () => {
    seed();
    mockParams = { id: 't1' };
    const r = render(createElement(TransferScreen));
    const del = pressable(r, t('accounts.transferForm.delete'));
    await act(async () => {
      await del.props.onPress();
    });
    expect(mockMoveTransferToBin).toHaveBeenCalledWith('t1');
    expect(mockSafeBack).toHaveBeenCalledTimes(1);
    const snack = useSnackbarStore.getState();
    expect(snack.current?.message).toBe(t('accounts.snackbar.transferDeleted'));
    await act(async () => {
      useSnackbarStore.getState().action();
    });
    expect(mockRestoreTransfer).toHaveBeenCalledWith('t1');
  });

  it('shows the missing state for a transfer in the bin', () => {
    seed(undefined, [transfer({ deletedAt: NOW })]);
    mockParams = { id: 't1' };
    const r = render(createElement(TransferScreen));
    expect(texts(r)).toContain(t('accounts.transferForm.missing'));
    expect(byTestId(r, SAVE_T)).toHaveLength(0);
  });
});

describe('account detail and list', () => {
  it('disables Transfer for an archived account and shows the banner', () => {
    seed();
    mockParams = { id: 'old' };
    const r = render(createElement(AccountDetail));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(byTestId(r, 'account-archived-banner')).toHaveLength(1);
    const transferBtn = r.root.findAll(
      (n) =>
        typeof n.type === 'string' &&
        n.props.accessibilityLabel === t('accounts.transfer') &&
        n.props.accessibilityState,
    );
    expect(transferBtn.length).toBeGreaterThan(0);
    expect(transferBtn[0].props.accessibilityState.disabled).toBe(true);
  });

  it('list renders an emoji and a max-length name without crashing', () => {
    seed([account({ name: '💼 Business 🏦' }), account({ id: 'b', name: 'b'.repeat(30), isDefault: false })]);
    const r = render(createElement(Accounts));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(texts(r)).toContain('💼 Business 🏦');
    expect(texts(r)).toContain('b'.repeat(30));
  });
});
