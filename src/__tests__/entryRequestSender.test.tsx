import { act, create, ReactTestRenderer } from 'react-test-renderer';
import type { MockPerson, PersonEntry } from '../data/mockPeople';
import type { SentRequest } from '../lib/entryRequest';

const mockCreate = jest.fn();
const mockCancel = jest.fn();
const mockSynced = jest.fn();
const mockWhatsApp = jest.fn();
const mockPendingChanges = jest.fn();
const mockSyncNow = jest.fn();
const mockRefresh = jest.fn(async () => undefined);
const mockStart = jest.fn();
const mockStop = jest.fn();

jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../lib/navGuard', () => ({ safePush: jest.fn(), safeBack: jest.fn() }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../lib/entryRequest', () => ({
  ...jest.requireActual('../lib/entryRequest'),
  createEntryRequest: (...a: unknown[]) => mockCreate(...a),
  cancelEntryRequest: (...a: unknown[]) => mockCancel(...a),
}));
jest.mock('../lib/shareLink', () => ({
  SHARE_BASE_URL: 'https://share.test',
  isShareAvailable: () => true,
  ensureSynced: () => mockSynced(),
}));
jest.mock('../db', () => ({ database: {} }));
jest.mock('../lib/sync/syncRunner', () => ({ countPendingChanges: () => mockPendingChanges() }));
jest.mock('../lib/sync/syncEngine', () => ({ syncNow: () => mockSyncNow() }));
jest.mock('../lib/whatsapp', () => ({ openWhatsApp: (...a: unknown[]) => mockWhatsApp(...a) }));
jest.mock('../store/useEntryRequestsStore', () => ({
  useEntryRequestsStore: jest.requireActual('zustand').create(() => ({
    byEntryId: {},
    available: true,
    refresh: () => mockRefresh(),
    startPolling: () => mockStart(),
    stopPolling: () => mockStop(),
    clear: () => undefined,
  })),
}));
jest.mock('../store/useProfileStore', () => ({
  useProfileStore: jest.requireActual('zustand').create(() => ({ name: 'Zain' })),
}));
jest.mock('../store/usePeopleStore', () => ({
  usePeopleStore: jest.requireActual('zustand').create(() => ({ people: [] })),
}));

import { ScrollView, StyleSheet } from 'react-native';
import { PersonTimeline } from '../components/people/PersonTimeline';
import { t } from '../i18n';
import { useDialogStore } from '../store/useDialogStore';
import { useEntryRequestsStore } from '../store/useEntryRequestsStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';

const TOKEN = 'a'.repeat(48);
const NEW_TOKEN = 'b'.repeat(48);
const entry: PersonEntry = {
  id: 'e1',
  amount: 50_000,
  direction: 'gave',
  note: 'Lunch',
  date: '2026-12-01',
  time: '1:00 PM',
  occurredAt: 1_700_000_000_000,
};
const person: MockPerson = { id: 'p1', name: 'Areesh', phone: '03001234567', entries: [entry] };
const name = person.name;

function request(patch: Partial<SentRequest> = {}): SentRequest {
  return {
    entryId: 'e1',
    token: TOKEN,
    status: 'pending',
    snapshot: {
      amount: entry.amount,
      direction: 'gave',
      note: 'Lunch',
      occurredAt: entry.occurredAt,
    },
    createdAt: 1,
    respondedAt: null,
    ...patch,
  };
}

const setRequest = (r?: SentRequest, available = true) =>
  useEntryRequestsStore.setState({ available, byEntryId: r ? { e1: r } : {} });

let tree: ReactTestRenderer;
function render(shown = entry) {
  act(() => {
    tree = create(
      <PersonTimeline
        groups={[{ key: 'dec', label: 'December', items: [{ entry: shown, runningBalance: 50_000 }] }]}
        personId="p1"
        todayKey="2026-12-28"
      />,
    );
  });
}
const text = () => JSON.stringify(tree.toJSON());
const pressables = (match: (props: Record<string, unknown>) => boolean) =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && match(n.props));
const option = (key: string) => pressables((p) => p.testID === `option-${key}`)[0];
const row = () => pressables((p) => p.accessibilityHint === t('people.entry.openA11y'))[0];
const openEntry = () => act(() => row().props.onPress());
const press = (key: string) => act(async () => option(key).props.onPress());

beforeEach(() => {
  jest.clearAllMocks();
  mockSynced.mockResolvedValue(true);
  mockPendingChanges.mockResolvedValue(0);
  mockSyncNow.mockResolvedValue(undefined);
  mockWhatsApp.mockResolvedValue(true);
  mockCreate.mockResolvedValue({ ok: true, data: { token: NEW_TOKEN } });
  mockCancel.mockResolvedValue({ ok: true, data: null });
  usePeopleStore.setState({ people: [person] });
  useDialogStore.setState({ visible: false, title: '', message: '' });
  setRequest();
});
afterEach(() => act(() => tree.unmount()));

it('hides every trace of the feature when it is unavailable', () => {
  setRequest(request(), false);
  render();
  openEntry();
  expect(option('request')).toBeUndefined();
  expect(text()).not.toContain(t('requests.state.pending', { name }));
  expect(option('edit')).toBeDefined();
  expect(option('delete')).toBeDefined();
  expect(useDialogStore.getState().visible).toBe(false);
});

it('polls only while the timeline is mounted', () => {
  render();
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(mockStop).not.toHaveBeenCalled();
  act(() => tree.unmount());
  expect(mockStop).toHaveBeenCalledTimes(1);
  render();
});

it('syncs, creates the request, opens WhatsApp and closes the sheet', async () => {
  const order: string[] = [];
  mockSynced.mockImplementation(async () => order.push('sync') > 0);
  mockCreate.mockImplementation(async () => {
    order.push('create');
    return { ok: true, data: { token: NEW_TOKEN } };
  });
  mockWhatsApp.mockImplementation(async () => order.push('whatsapp') > 0);
  render();
  openEntry();
  await press('request');
  expect(order).toEqual(['sync', 'create', 'whatsapp']);
  expect(mockCreate).toHaveBeenCalledWith('e1');
  expect(mockWhatsApp).toHaveBeenCalledWith(
    '03001234567',
    expect.stringContaining(`https://share.test/#r=${NEW_TOKEN}`),
  );
  expect(option('request')).toBeUndefined();
});

it('does not send old figures when the entry has not synced', async () => {
  mockSynced.mockResolvedValue(false);
  render();
  openEntry();
  await press('request');
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockWhatsApp).not.toHaveBeenCalled();
  expect(useDialogStore.getState().message).toBe(t('requests.syncFailed'));
});

it('syncs again when the entry changed during the upload', async () => {
  const order: string[] = [];
  mockPendingChanges.mockResolvedValueOnce(1).mockResolvedValue(0);
  mockSynced.mockImplementation(async () => order.push('sync') > 0);
  mockSyncNow.mockImplementation(async () => void order.push('again'));
  mockCreate.mockImplementation(async () => {
    order.push('create');
    return { ok: true, data: { token: NEW_TOKEN } };
  });
  render();
  openEntry();
  await press('request');
  expect(order).toEqual(['sync', 'again', 'sync', 'create']);
});

it('gives up cleanly when changes never finish uploading', async () => {
  mockPendingChanges.mockResolvedValue(1);
  render();
  openEntry();
  await press('request');
  expect(mockSynced.mock.calls.length).toBeLessThanOrEqual(5);
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockWhatsApp).not.toHaveBeenCalled();
  expect(useDialogStore.getState().message).toBe(t('requests.syncFailed'));
  openEntry();
  expect(option('request').props.disabled).toBe(false);
});

it.each(['en', 'ur'] as const)('explains the request limit without blaming the connection (%s)', async (language) => {
  useSettingsStore.setState({ language });
  try {
    mockCreate.mockResolvedValue({ ok: false, error: 'limited' });
    render();
    openEntry();
    await press('request');
    const { title, message } = useDialogStore.getState();
    expect(title).toBe(t('requests.sendFailed'));
    expect(message).toBe(t('requests.limited'));
    expect(message).not.toBe('requests.limited');
    expect(message).not.toMatch(/connection|internet/i);
    expect(mockWhatsApp).not.toHaveBeenCalled();
  } finally {
    useSettingsStore.setState({ language: 'en' });
  }
});

it('reports a failed request but stays silent when the server lacks the feature', async () => {
  mockCreate.mockResolvedValueOnce({ ok: false, error: 'failed' });
  render();
  openEntry();
  await press('request');
  expect(useDialogStore.getState().title).toBe(t('requests.sendFailed'));
  useDialogStore.setState({ visible: false });

  mockCreate.mockResolvedValueOnce({ ok: false, error: 'unavailable' });
  openEntry();
  await press('request');
  expect(useDialogStore.getState().visible).toBe(false);
  expect(mockWhatsApp).not.toHaveBeenCalled();
});

it('ignores a second tap while a request is being prepared', async () => {
  let finish!: (ok: boolean) => void;
  mockSynced.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  render();
  openEntry();
  const first = option('request').props.onPress;
  await act(async () => {
    first();
    first();
  });
  expect(option('request').props.disabled).toBe(true);
  expect(text()).toContain(t('requests.working'));
  await act(async () => finish(true));
  expect(mockCreate).toHaveBeenCalledTimes(1);
});

it.each(['pending', 'accepted', 'rejected', 'expired'] as const)(
  'shows the %s status on the entry and in its accessibility label',
  (status) => {
    setRequest(request({ status }));
    render();
    const label = t(`requests.state.${status}`, { name });
    expect(text()).toContain(label);
    expect(row().props.accessibilityLabel).toContain(label);
  },
);

const STATUS_WORDS = {
  en: { pending: 'Pending', accepted: 'Accepted', rejected: 'Rejected', expired: 'Expired', stale: 'Changed' },
  ur: { pending: 'Pending', accepted: 'Accept', rejected: 'Reject', expired: 'Waqt khatam', stale: 'Badli' },
};
it.each(
  (['en', 'ur'] as const).flatMap((language) =>
    (['pending', 'accepted', 'rejected', 'expired', 'stale'] as const).map((state) => [state, language] as const),
  ),
)('starts the visible %s label with the status (%s)', (state, language) => {
  useSettingsStore.setState({ language });
  try {
    usePeopleStore.setState({ people: [{ ...person, name: 'Muhammad Abdul Rehman Khan' }] });
    setRequest(
      state === 'stale'
        ? request({ snapshot: { ...request().snapshot, amount: 1 } })
        : request({ status: state }),
    );
    render();
    const badge = tree.root.findAll((n) => n.props.testID === `entry-request-${state}`)[0];
    const label = badge.findAll((n) => typeof n.props.children === 'string')[0];
    expect(label.props.children.startsWith(STATUS_WORDS[language][state])).toBe(true);
    const sentence = t(`requests.state.${state}`, { name: 'Muhammad Abdul Rehman Khan' });
    expect(label.props.accessibilityLabel).toBe(sentence);
    expect(row().props.accessibilityLabel).toContain(sentence);
  } finally {
    useSettingsStore.setState({ language: 'en' });
  }
});

it('scrolls the actions so Delete stays reachable on a short screen', () => {
  setRequest(request());
  render();
  openEntry();
  const scroll = tree.root.findAllByType(ScrollView).find((s) =>
    s.findAll((n) => n.props.testID === 'option-delete').length > 0,
  );
  expect(scroll).toBeDefined();
  expect(StyleSheet.flatten(scroll!.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 1 });
});

it('shows no status for a cancelled request', () => {
  setRequest(request({ status: 'cancelled' }));
  render();
  expect(text()).not.toContain('entry-request-');
  openEntry();
  expect(text()).toContain(t('requests.send', { name }));
});

it('sends the same link again while pending, and can cancel it', async () => {
  setRequest(request());
  render();
  openEntry();
  await press('request');
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockWhatsApp).toHaveBeenCalledWith('03001234567', expect.stringContaining(`#r=${TOKEN}`));
  openEntry();
  await press('requestCancel');
  expect(mockCancel).toHaveBeenCalledWith('e1');
  expect(mockRefresh).toHaveBeenCalled();
});

it('does not offer to send an accepted entry again', () => {
  setRequest(request({ status: 'accepted' }));
  render();
  openEntry();
  expect(option('request')).toBeUndefined();
  expect(option('edit')).toBeDefined();
});

it.each(['pending', 'accepted', 'rejected'] as const)(
  'marks a %s request as out of date after an edit and sends a new one',
  async (status) => {
    setRequest(request({ status, snapshot: { ...request().snapshot, amount: 40_000 } }));
    render();
    expect(text()).toContain(t('requests.state.stale'));
    expect(text()).not.toContain(t(`requests.state.${status}`, { name }));
    openEntry();
    const body = status === 'accepted' ? 'requests.staleAcceptedBody' : 'requests.staleBody';
    expect(text()).toContain(t(body, { name }));
    await press('request');
    expect(mockCreate).toHaveBeenCalledWith('e1');
  },
);

it('can still cancel a pending request after the entry was edited', async () => {
  setRequest(request({ snapshot: { ...request().snapshot, amount: 40_000 } }));
  render();
  openEntry();
  expect(text()).toContain(t('requests.stalePendingBody', { name }));
  expect(t('requests.stalePendingBody')).toContain('earlier link stops working');
  await press('requestCancel');
  expect(mockCancel).toHaveBeenCalledWith('e1');
});

it.each(['accepted', 'rejected', 'expired'] as const)('has nothing to cancel once an edited request is %s', (status) => {
  setRequest(request({ status, snapshot: { ...request().snapshot, amount: 40_000 } }));
  render();
  openEntry();
  expect(option('requestCancel')).toBeUndefined();
});

it('does not offer to send back an entry that came from a request', () => {
  const received = { ...entry, id: 'request-11111111-2222-4333-8444-555555555555' };
  render(received);
  openEntry();
  expect(option('request')).toBeUndefined();
  expect(option('edit')).toBeDefined();
  expect(option('delete')).toBeDefined();
});
