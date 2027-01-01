jest.mock('../db/repositories/accounts', () => ({}));
jest.mock('../db/repositories/expenses', () => ({
  createExpense: jest.fn(),
  fetchAllExpenses: jest.fn(async () => []),
  moveExpenseToBin: jest.fn(async () => {}),
  permanentlyDeleteExpense: jest.fn(async () => {}),
  purgeExpiredExpenses: jest.fn(async () => {}),
  renameExpenseCategory: jest.fn(async () => {}),
  restoreExpense: jest.fn(async () => {}),
  updateExpense: jest.fn(),
}));
jest.mock('../db/repositories/people', () => ({
  createEntry: jest.fn(),
  createPerson: jest.fn(),
  fetchAllPeople: jest.fn(async () => []),
  movePersonToBin: jest.fn(async () => {}),
  permanentlyDeletePerson: jest.fn(async () => {}),
  purgeExpiredPeople: jest.fn(async () => {}),
  restorePerson: jest.fn(async () => {}),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), warning: jest.fn(), success: jest.fn(), select: jest.fn() },
}));

import * as expRepo from '../db/repositories/expenses';
import * as peopleRepo from '../db/repositories/people';
import { confirmMoveToBin, confirmPermanentDelete, useExpensesStore } from '../store/useExpensesStore';
import { useDialogStore } from '../store/useDialogStore';
import { usePeopleStore } from '../store/usePeopleStore';

const exp = (id: string, extra = {}) => ({ id, note: 'n', amount: -100, category: 'Food', ...extra }) as any;

beforeEach(() => {
  jest.clearAllMocks();
  useDialogStore.setState({ visible: false });
  useExpensesStore.setState({ expenses: [exp('a'), exp('b', { deletedAt: 1 })] });
  usePeopleStore.setState({ people: [{ id: 'p', name: 'P', entries: [] } as any] });
});

describe('dialog confirm re-entrancy', () => {
  it('fires onConfirm once when confirm is tapped twice', () => {
    const onConfirm = jest.fn();
    useDialogStore.getState().show({ title: 't', message: 'm', onConfirm });
    useDialogStore.getState().confirm();
    useDialogStore.getState().confirm();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(useDialogStore.getState().visible).toBe(false);
  });

  it('does not fire a stale onConfirm after dismissal', () => {
    const onConfirm = jest.fn();
    useDialogStore.getState().show({ title: 't', message: 'm', onConfirm });
    useDialogStore.getState().cancel();
    useDialogStore.getState().confirm();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('showing a second dialog cancels the first', () => {
    const onCancel = jest.fn();
    const first = jest.fn();
    useDialogStore.getState().show({ title: 'a', message: 'a', onConfirm: first, onCancel });
    useDialogStore.getState().show({ title: 'b', message: 'b', onConfirm: jest.fn() });
    expect(onCancel).toHaveBeenCalledTimes(1);
    useDialogStore.getState().confirm();
    expect(first).not.toHaveBeenCalled();
  });

  it('move to bin via dialog hits the db once on double tap', async () => {
    confirmMoveToBin('a', 'n');
    useDialogStore.getState().confirm();
    useDialogStore.getState().confirm();
    await Promise.resolve();
    expect(expRepo.moveExpenseToBin).toHaveBeenCalledTimes(1);
  });

  it('permanent delete via dialog hits the db once on double tap', async () => {
    confirmPermanentDelete('a', 'n');
    useDialogStore.getState().confirm();
    useDialogStore.getState().confirm();
    await Promise.resolve();
    expect(expRepo.permanentlyDeleteExpense).toHaveBeenCalledTimes(1);
  });
});

describe('store action idempotence', () => {
  it('concurrent moveToBin then repeat does not double-delete', async () => {
    const s = useExpensesStore.getState();
    await s.moveToBin('a');
    await s.moveToBin('a');
    expect(expRepo.moveExpenseToBin).toHaveBeenCalledTimes(1);
  });

  it('restoring a live or already-restored expense is a no-op', async () => {
    const s = useExpensesStore.getState();
    await s.restoreExpense('a');
    expect(expRepo.restoreExpense).not.toHaveBeenCalled();
    await s.restoreExpense('b');
    await s.restoreExpense('b');
    expect(expRepo.restoreExpense).toHaveBeenCalledTimes(1);
  });

  it('permanentlyDelete twice only deletes once', async () => {
    const s = useExpensesStore.getState();
    await s.permanentlyDelete('b');
    await s.permanentlyDelete('b');
    expect(expRepo.permanentlyDeleteExpense).toHaveBeenCalledTimes(1);
  });

  it('addExpense with a repeated id never duplicates the row', async () => {
    (expRepo.createExpense as jest.Mock).mockResolvedValue(exp('a'));
    await useExpensesStore.getState().addExpense({} as any);
    expect(useExpensesStore.getState().expenses.filter((e) => e.id === 'a')).toHaveLength(1);
  });

  it('people: addPerson dedupes id; bin ops are idempotent', async () => {
    (peopleRepo.createPerson as jest.Mock).mockResolvedValue({ id: 'p', name: 'P' });
    await usePeopleStore.getState().addPerson('P');
    expect(usePeopleStore.getState().people).toHaveLength(1);
    await usePeopleStore.getState().moveToBin('p');
    await usePeopleStore.getState().moveToBin('p');
    expect(peopleRepo.movePersonToBin).toHaveBeenCalledTimes(1);
    await usePeopleStore.getState().permanentlyDelete('p');
    await usePeopleStore.getState().permanentlyDelete('p');
    expect(peopleRepo.permanentlyDeletePerson).toHaveBeenCalledTimes(1);
  });
});
