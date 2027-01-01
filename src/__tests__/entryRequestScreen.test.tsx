import { act, create, ReactTestRenderer } from 'react-test-renderer';
import type { MockPerson } from '../data/mockPeople';
import type { IncomingRequest } from '../lib/entryRequest';

const mockGet = jest.fn();
const mockRespond = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockCanGoBack = false;
const TOKEN = 'a'.repeat(48);

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ token: 'a'.repeat(48) }),
  router: { canGoBack: () => mockCanGoBack },
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncStatusPill: () => null,
  SyncDot: () => null,
}));
jest.mock('../lib/navGuard', () => ({
  safeBack: () => mockBack(),
  safeReplace: (href: string) => mockReplace(href),
  safePush: jest.fn(),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../lib/shareLink', () => ({
  SHARE_BASE_URL: 'https://share.test',
  isShareAvailable: () => true,
}));
jest.mock('../lib/entryRequest', () => ({
  ...jest.requireActual('../lib/entryRequest'),
  getIncomingRequest: (...a: unknown[]) => mockGet(...a),
  respondToRequest: (...a: unknown[]) => mockRespond(...a),
}));
jest.mock('../db/repositories/people', () => ({
  PERSON_NAME_MAX_LENGTH: 60,
  incomingEntryId: (id: string) => `request-${id}`,
}));
jest.mock('../store/usePeopleStore', () => ({
  usePeopleStore: jest.requireActual('zustand').create(() => ({ people: [] })),
}));

import EntryRequestScreen from '../../app/entry-request';
import { t } from '../i18n';
import { formatAmount } from '../lib/money';
import { useDialogStore } from '../store/useDialogStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';

const incoming = (patch: Partial<IncomingRequest> = {}): IncomingRequest => ({
  requestId: 'r1',
  ownerName: 'Abdul',
  status: 'pending',
  snapshot: { amount: 50_000, direction: 'gave', note: 'Lunch', occurredAt: 1_700_000_000_000 },
  isOwner: false,
  replacesAccepted: false,
  replaced: false,
  replacementPending: false,
  ...patch,
});
const ok = (patch?: Partial<IncomingRequest>) => ({ ok: true, data: incoming(patch) });
const MINE = { ...incoming().snapshot, direction: 'received' };

const addPerson = jest.fn();
const acceptIncomingEntry = jest.fn();
const permanentlyDelete = jest.fn();

function addEntryToStore(personId: string, requestId: string) {
  usePeopleStore.setState((s) => ({
    people: s.people.map((p) =>
      p.id === personId
        ? { ...p, entries: [{ ...MINE, id: `request-${requestId}`, date: '', time: '' } as never] }
        : p,
    ),
  }));
}

const person = (id: string, name: string, extra: Partial<MockPerson> = {}): MockPerson => ({
  id,
  name,
  entries: [],
  ...extra,
});

let tree: ReactTestRenderer;
async function render() {
  await act(async () => {
    tree = create(<EntryRequestScreen />);
  });
}
const text = () => JSON.stringify(tree.toJSON());
const byId = (testID: string) =>
  tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0];
const press = (testID: string) => act(async () => byId(testID).props.onPress());

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockCanGoBack = false;
  mockGet.mockResolvedValue(ok());
  mockRespond.mockImplementation(async (_token: string, accept: boolean) =>
    ok({ status: accept ? 'accepted' : 'rejected' }),
  );
  addPerson.mockImplementation(async (name: string) => {
    usePeopleStore.setState((s) => ({ people: [person('new1', name), ...s.people] }));
    return 'new1';
  });
  acceptIncomingEntry.mockImplementation(async (personId: string, requestId: string) => {
    addEntryToStore(personId, requestId);
    return 'added';
  });
  permanentlyDelete.mockResolvedValue(undefined);
  usePeopleStore.setState({
    people: [person('p1', 'Areesh'), person('p2', 'abdul '), person('p3', 'Old', { deletedAt: 5 })],
    addPerson,
    acceptIncomingEntry,
    permanentlyDelete,
  });
  useDialogStore.setState({ visible: false, title: '', message: '' });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

it("shows the entry from the recipient's side", async () => {
  await render();
  const params = { name: 'Abdul', amount: formatAmount(50_000) };
  expect(mockGet).toHaveBeenCalledWith(TOKEN);
  expect(text()).toContain(t('requests.from', params));
  expect(text()).toContain(t('requests.youGot', params));
  expect(text()).toContain(t('requests.youOwe', params));
  expect(text()).toContain('Lunch');
});

it('mirrors the wording when the sender received the money', async () => {
  mockGet.mockResolvedValue(ok({ snapshot: { ...incoming().snapshot, direction: 'received' } }));
  await render();
  const params = { name: 'Abdul', amount: formatAmount(50_000) };
  expect(text()).toContain(t('requests.youGave', params));
  expect(text()).toContain(t('requests.owesYou', params));
});

it('accepts with the matching person preselected and adds the mirrored entry', async () => {
  await render();
  await press('request-accept');
  expect(mockRespond).not.toHaveBeenCalled();
  expect(byId('incoming-person-p2').props.selected).toBe(true);
  expect(byId('incoming-person-p3')).toBeUndefined();
  await press('incoming-person-confirm');
  expect(mockRespond).toHaveBeenCalledWith(TOKEN, true);
  expect(acceptIncomingEntry).toHaveBeenCalledWith('p2', 'r1', MINE);
  expect(text()).toContain(t('requests.added'));
  await press('request-finish');
  expect(mockReplace).toHaveBeenCalledWith('/person/p2');
});

it('creates a new person with the sender name', async () => {
  usePeopleStore.setState({ people: [person('p1', 'Areesh')] });
  await render();
  await press('request-accept');
  expect(byId('incoming-person-confirm').props.disabled).toBe(true);
  await press('incoming-person-new');
  await press('incoming-person-confirm');
  expect(addPerson).toHaveBeenCalledWith('Abdul');
  expect(acceptIncomingEntry).toHaveBeenCalledWith('new1', 'r1', MINE);
  expect(permanentlyDelete).not.toHaveBeenCalled();
});

it('lets the recipient retry a failed local save without answering or creating twice', async () => {
  usePeopleStore.setState({ people: [] });
  acceptIncomingEntry.mockRejectedValueOnce(new Error('disk'));
  await render();
  await press('request-accept');
  await press('incoming-person-confirm');
  expect(text()).not.toContain(t('requests.added'));
  await press('incoming-person-confirm');
  expect(mockRespond).toHaveBeenCalledTimes(1);
  expect(addPerson).toHaveBeenCalledTimes(1);
  expect(text()).toContain(t('requests.added'));
});

it('removes a person it created when the entry turns out to be added already', async () => {
  usePeopleStore.setState({ people: [] });
  acceptIncomingEntry.mockResolvedValue('alreadyAdded');
  await render();
  await press('request-accept');
  await press('incoming-person-confirm');
  expect(permanentlyDelete).toHaveBeenCalledWith('new1');
  expect(text()).toContain(t('requests.alreadyAdded'));
});

it('finishes an entry that was accepted in the browser without answering again', async () => {
  mockGet.mockResolvedValue(ok({ status: 'accepted' }));
  await render();
  expect(byId('request-reject')).toBeUndefined();
  await press('request-add');
  await press('incoming-person-confirm');
  expect(mockRespond).not.toHaveBeenCalled();
  expect(acceptIncomingEntry).toHaveBeenCalledTimes(1);
});

it('recognises an entry that is already in the ledger', async () => {
  addEntryToStore('p1', 'r1');
  mockGet.mockResolvedValue(ok({ status: 'accepted' }));
  await render();
  expect(text()).toContain(t('requests.alreadyAdded'));
  expect(byId('request-add')).toBeUndefined();
  await press('request-finish');
  expect(mockReplace).toHaveBeenCalledWith('/person/p1');
});

it('ignores a double tap on the confirm button', async () => {
  await render();
  await press('request-accept');
  const confirm = byId('incoming-person-confirm').props.onPress;
  await act(async () => {
    confirm();
    confirm();
  });
  expect(mockRespond).toHaveBeenCalledTimes(1);
  expect(acceptIncomingEntry).toHaveBeenCalledTimes(1);
});

it('adds nothing when somebody rejected the request first', async () => {
  mockRespond.mockResolvedValue(ok({ status: 'rejected' }));
  await render();
  await press('request-accept');
  await press('incoming-person-confirm');
  expect(acceptIncomingEntry).not.toHaveBeenCalled();
  expect(text()).toContain(t('requests.rejected'));
});

it('confirms before rejecting and adds nothing', async () => {
  await render();
  await press('request-reject');
  expect(mockRespond).not.toHaveBeenCalled();
  expect(useDialogStore.getState().destructive).toBe(true);
  await act(async () => useDialogStore.getState().confirm());
  expect(mockRespond).toHaveBeenCalledWith(TOKEN, false);
  expect(acceptIncomingEntry).not.toHaveBeenCalled();
  expect(text()).toContain(t('requests.rejected'));
});

it('keeps the request open when the answer could not be sent', async () => {
  mockRespond.mockResolvedValue({ ok: false, error: 'failed' });
  await render();
  await press('request-accept');
  await press('incoming-person-confirm');
  expect(useDialogStore.getState().title).toBe(t('requests.answerFailed'));
  expect(acceptIncomingEntry).not.toHaveBeenCalled();
  expect(byId('request-accept')).toBeDefined();
});

it.each(['pending', 'accepted'] as const)(
  'warns about double counting when a %s request replaces an accepted one',
  async (status) => {
    mockGet.mockResolvedValue(ok({ status, replacesAccepted: true }));
    await render();
    expect(text()).toContain(t('requests.replacesAccepted'));
  },
);

it('does not warn about an ordinary request', async () => {
  await render();
  expect(text()).not.toContain(t('requests.replacesAccepted'));
});

it('does not offer to add an accepted entry that accepted figures have replaced', async () => {
  mockGet.mockResolvedValue(ok({ status: 'accepted', replaced: true }));
  await render();
  expect(text()).toContain(t('requests.replaced'));
  expect(byId('request-add')).toBeUndefined();
});

it('mentions newer figures that are still waiting and lets the recipient decide', async () => {
  mockGet.mockResolvedValue(ok({ status: 'accepted', replacementPending: true }));
  await render();
  expect(text()).toContain(t('requests.replacementPending'));
  expect(text()).not.toContain(t('requests.replaced'));
  expect(byId('request-add')).toBeDefined();
});

it('still says that a replaced entry was added', async () => {
  addEntryToStore('p1', 'r1');
  mockGet.mockResolvedValue(ok({ status: 'accepted', replaced: true }));
  await render();
  expect(text()).toContain(t('requests.alreadyAdded'));
  expect(text()).toContain(t('requests.replacedAdded'));
  expect(byId('request-finish')).toBeDefined();
});

it('adds nothing when the entry was replaced after the screen was opened', async () => {
  mockGet.mockResolvedValueOnce(ok({ status: 'accepted' }));
  await render();
  await press('request-add');
  mockGet.mockResolvedValue(ok({ status: 'accepted', replaced: true }));
  await press('incoming-person-confirm');
  expect(acceptIncomingEntry).not.toHaveBeenCalled();
  expect(addPerson).not.toHaveBeenCalled();
  expect(text()).toContain(t('requests.replaced'));
  expect(byId('incoming-person-confirm')).toBeUndefined();
});

it('keeps an accepted entry open when it cannot be checked before adding', async () => {
  mockGet.mockResolvedValueOnce(ok({ status: 'accepted' }));
  await render();
  await press('request-add');
  mockGet.mockResolvedValueOnce({ ok: false, error: 'failed' });
  await press('incoming-person-confirm');
  expect(acceptIncomingEntry).not.toHaveBeenCalled();
  expect(useDialogStore.getState().title).toBe(t('requests.addFailed'));
  mockGet.mockResolvedValue(ok({ status: 'accepted' }));
  await press('incoming-person-confirm');
  expect(acceptIncomingEntry).toHaveBeenCalledTimes(1);
});

it('gives the sender no way to answer', async () => {
  mockGet.mockResolvedValue(ok({ isOwner: true }));
  await render();
  expect(text()).toContain(t('requests.ownTitle'));
  expect(byId('request-accept')).toBeUndefined();
  expect(byId('request-reject')).toBeUndefined();
});

it.each(['rejected', 'cancelled', 'expired'] as const)('explains a %s request', async (status) => {
  mockGet.mockResolvedValue(ok({ status }));
  await render();
  expect(text()).toContain(t(`requests.${status}`));
  expect(byId('request-accept')).toBeUndefined();
  expect(byId('request-add')).toBeUndefined();
});

it.each(['notFound', 'unavailable'] as const)('explains a %s link', async (error) => {
  mockGet.mockResolvedValue({ ok: false, error });
  await render();
  expect(text()).toContain(t(`requests.${error}Title`));
});

it('can retry after a loading failure', async () => {
  mockGet.mockResolvedValueOnce({ ok: false, error: 'failed' });
  await render();
  expect(text()).toContain(t('requests.loadFailedTitle'));
  const retry = tree.root.findAll(
    (n) => n.props.label === t('common.retry') && typeof n.props.onPress === 'function',
  )[0];
  await act(async () => retry.props.onPress());
  expect(byId('request-accept')).toBeDefined();
});

it('leaves to the People tab when a link opened the app on this screen', async () => {
  await render();
  const back = () =>
    tree.root.findAll(
      (n) =>
        n.props.accessibilityLabel === t('common.back') && typeof n.props.onPress === 'function',
    )[0];
  act(() => back().props.onPress());
  expect(mockReplace).toHaveBeenCalledWith('/people');
  mockCanGoBack = true;
  act(() => back().props.onPress());
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it.each(['cancelled', 'expired'] as const)('reveals nothing about a %s request', async (status) => {
  for (const result of [ok({ status }), { ok: false, error: status }]) {
    mockGet.mockResolvedValue(result);
    await render();
    expect(text()).toContain(t(`requests.${status}`));
    expect(text()).not.toContain('Lunch');
    expect(text()).not.toContain(formatAmount(50_000));
    expect(text()).not.toContain('Abdul');
  }
});

it('hides the figures when the request ended before the answer arrived', async () => {
  mockRespond.mockResolvedValue({ ok: false, error: 'cancelled' });
  await render();
  await press('request-accept');
  await press('incoming-person-confirm');
  expect(text()).toContain(t('requests.cancelled'));
  expect(text()).not.toContain('Lunch');
  expect(acceptIncomingEntry).not.toHaveBeenCalled();
});

it.each([
  ['gave', 'Sirf is entry ke hisaab se aap ne Abdul ko'],
  ['received', 'Sirf is entry ke hisaab se Abdul ne aap ko'],
] as const)('says who owes whom in Roman Urdu when the sender %s', async (direction, words) => {
  useSettingsStore.setState({ language: 'ur' });
  try {
    mockGet.mockResolvedValue(ok({ snapshot: { ...incoming().snapshot, direction } }));
    await render();
    expect(text()).toContain(`${words} ${formatAmount(50_000)} dene hain.`);
  } finally {
    useSettingsStore.setState({ language: 'en' });
  }
});
