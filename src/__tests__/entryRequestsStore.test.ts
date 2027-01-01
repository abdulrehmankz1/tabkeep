const mockList = jest.fn();
jest.mock('../lib/entryRequest', () => ({ listEntryRequests: () => mockList() }));
jest.mock('../store/useAppFlowStore', () => {
  const { create } = require('zustand');
  return { useAppFlowStore: create(() => ({ isSignedIn: true })) };
});

import { AppState } from 'react-native';
import { useAppFlowStore } from '../store/useAppFlowStore';
import { ENTRY_REQUEST_POLL_MS, useEntryRequestsStore } from '../store/useEntryRequestsStore';

const store = () => useEntryRequestsStore.getState();
const signIn = (isSignedIn: boolean) => (useAppFlowStore as any).setState({ isSignedIn });
const request = (entryId: string, status = 'pending') => ({ entryId, status }) as any;
const listed = (...data: unknown[]) => ({ ok: true, data });

let appStateListener: (state: string) => void = () => undefined;
const remove = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: any) => {
    appStateListener = fn;
    return { remove };
  }) as any);
  mockList.mockReset().mockResolvedValue(listed());
  signIn(true);
  store().clear();
});
afterEach(() => {
  store().stopPolling();
  store().stopPolling();
  jest.useRealTimers();
});

it('is hidden until the server answers, then keyed by entry', async () => {
  expect(store().available).toBe(false);
  mockList.mockResolvedValue(listed(request('e1'), request('e2', 'rejected')));
  await store().refresh();
  expect(store().available).toBe(true);
  expect(store().byEntryId.e2.status).toBe('rejected');
});

it('hides itself and stops polling when unavailable, and recovers', async () => {
  mockList.mockResolvedValue({ ok: false, error: 'unavailable' });
  store().startPolling();
  await jest.advanceTimersByTimeAsync(ENTRY_REQUEST_POLL_MS * 3);
  expect(mockList).toHaveBeenCalledTimes(1);
  expect(store().available).toBe(false);
  mockList.mockResolvedValue(listed(request('e1')));
  await store().refresh();
  await jest.advanceTimersByTimeAsync(ENTRY_REQUEST_POLL_MS);
  expect(mockList).toHaveBeenCalledTimes(3);
  expect(store().available).toBe(true);
});

it('keeps what it knows through a network failure', async () => {
  mockList.mockResolvedValue(listed(request('e1')));
  await store().refresh();
  mockList.mockResolvedValue({ ok: false, error: 'failed' });
  await store().refresh();
  expect(store()).toMatchObject({ available: true, byEntryId: { e1: { entryId: 'e1' } } });
});

it('reloads once more when a refresh is asked for mid-flight', async () => {
  let release: (v: unknown) => void = () => undefined;
  mockList.mockReturnValueOnce(new Promise((r) => (release = r))).mockResolvedValue(listed(request('e1')));
  const first = store().refresh();
  const second = store().refresh();
  void store().refresh();
  release(listed());
  await Promise.all([first, second]);
  expect(mockList).toHaveBeenCalledTimes(2);
  expect(store().byEntryId.e1).toBeDefined();
});

it('polls while watched, pauses in the background, and stops with the last watcher', async () => {
  store().startPolling();
  store().startPolling();
  await jest.advanceTimersByTimeAsync(ENTRY_REQUEST_POLL_MS);
  expect(mockList).toHaveBeenCalledTimes(2);
  appStateListener('background');
  await jest.advanceTimersByTimeAsync(ENTRY_REQUEST_POLL_MS * 3);
  expect(mockList).toHaveBeenCalledTimes(2);
  appStateListener('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(mockList).toHaveBeenCalledTimes(3);
  store().stopPolling();
  await jest.advanceTimersByTimeAsync(ENTRY_REQUEST_POLL_MS);
  expect(mockList).toHaveBeenCalledTimes(4);
  store().stopPolling();
  await jest.advanceTimersByTimeAsync(ENTRY_REQUEST_POLL_MS * 3);
  expect(mockList).toHaveBeenCalledTimes(4);
  expect(remove).toHaveBeenCalled();
});

it('drops a response that lands after sign-out', async () => {
  let release: (v: unknown) => void = () => undefined;
  mockList.mockReturnValue(new Promise((r) => (release = r)));
  const pending = store().refresh();
  signIn(false);
  release(listed(request('e1')));
  await pending;
  expect(store()).toMatchObject({ available: false, byEntryId: {} });
  await store().refresh();
  expect(mockList).toHaveBeenCalledTimes(1);
});
