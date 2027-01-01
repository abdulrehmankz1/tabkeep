import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../db/index', () => {
  const { Database: DB } = require('@nozbe/watermelondb');
  const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
  const sch = require('../db/schema').default;
  const mig = require('../db/migrations').default;
  const m = require('../db/models');
  const adapter = new Loki({ schema: sch, migrations: mig, useWebWorker: false, useIncrementalIndexedDB: false });
  return { database: new DB({ adapter, modelClasses: m.ALL_MODEL_CLASSES }) };
});
let mockPicked = '';
jest.mock('expo-file-system', () => ({
  File: class {
    static pickFileAsync: () => Promise<unknown> = async () => ({ canceled: false, result: { text: async () => mockPicked } });
  },
  Paths: { cache: '' },
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../lib/logSheetPhotos', () => ({ photoExists: () => true }));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/SyncStatusPill', () => ({ SyncStatusPill: () => null, SyncDot: () => null }));
jest.mock('../lib/navGuard', () => ({ safePush: jest.fn(), safeBack: jest.fn(), safeReplace: jest.fn() }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../lib/sync/connectivity', () => ({ isOnline: async () => true }));
jest.mock('../store/useAppFlowStore', () => ({
  useAppFlowStore: jest.requireActual('zustand').create(() => ({ isSignedIn: true, user: null })),
}));

let mockToken = '';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ token: mockToken }),
  router: { canGoBack: () => false },
}));

let mockLocalAuth = false;
let mockRpc: (name: string, args?: any) => Promise<{ data: any; error: any }>;
jest.mock('../lib/supabase', () => ({
  get isLocalAuth() {
    return mockLocalAuth;
  },
  supabase: { rpc: (name: string, args?: any) => mockRpc(name, args) },
  auth: {},
}));

import { Linking, Share } from 'react-native';
import EntryRequestScreen from '../../app/entry-request';
import { PersonTimeline } from '../components/people/PersonTimeline';
import { groupEntriesByMonth } from '../components/people/personStats';
import { database } from '../db/index';
import { t } from '../i18n';
import { createBackupPayload, importBackup } from '../lib/backup';
import { calculateBalance } from '../lib/balance';
import { formatAmount } from '../lib/money';
import { SHARE_BASE_URL } from '../lib/shareLink';
import { startSync, stopSync, syncNow } from '../lib/sync/syncEngine';
import { useAppFlowStore } from '../store/useAppFlowStore';
import { useDialogStore } from '../store/useDialogStore';
import { useEntryRequestsStore } from '../store/useEntryRequestsStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useProfileStore } from '../store/useProfileStore';
import { useSettingsStore } from '../store/useSettingsStore';

const DAY = 86_400_000;
const WHEN = new Date(2026, 11, 1, 13, 0).getTime();
const MISSING = { data: null, error: { code: 'PGRST202', message: 'Could not find the function in the schema cache' } };
const clone = (value: unknown) => JSON.parse(JSON.stringify(value));

type Row = Record<string, any>;

class FakeCloud {
  user: string | null = 'zain';
  names: Record<string, string> = { zain: 'Zain', areesh: 'Areesh' };
  rows: Record<'people' | 'transactions' | 'expenses', Row[]> = { people: [], transactions: [], expenses: [] };
  requests: Row[] = [];
  migrated = true;
  offsetMs = 0;
  clock = 1000;
  calls: string[] = [];
  override: Record<string, (run: () => unknown) => unknown> = {};

  rpc = async (name: string, args: any = {}) => {
    this.calls.push(name);
    if (/entry_request/.test(name) && !this.migrated) return MISSING;
    const handler = (this as any)[name];
    if (!handler) return MISSING;
    const run = () => handler.call(this, args);
    try {
      const data = this.override[name] ? await this.override[name](run) : run();
      return { data: data === undefined ? null : clone(data), error: null };
    } catch (error: any) {
      return { data: null, error: { code: error.code ?? '', message: error.message } };
    }
  };

  pull_changes({ last_pulled_at: last }: any) {
    const since = last ?? 0;
    const changes: Row = {};
    for (const [table, rows] of Object.entries(this.rows)) {
      const mine = rows.filter((r) => r.user_id === this.user);
      const strip = ({ user_id, _ins, _upd, _del, ...rest }: any) => rest;
      changes[table] = {
        created: mine.filter((r) => !r._del && r._ins > since).map(strip),
        updated: mine.filter((r) => !r._del && r._ins <= since && r._upd > since).map(strip),
        deleted: mine.filter((r) => r._del > since).map((r) => r.id),
      };
    }
    return { changes, timestamp: ++this.clock };
  }

  push_changes({ changes }: any) {
    for (const [table, rows] of Object.entries(this.rows)) {
      const change = changes[table] ?? {};
      for (const row of [...(change.created ?? []), ...(change.updated ?? [])]) {
        const now = ++this.clock;
        const existing = rows.find((r) => r.id === row.id && r.user_id === this.user);
        if (existing) Object.assign(existing, row, { _upd: now, _del: 0 });
        else rows.push({ ...row, user_id: this.user, _ins: now, _upd: now, _del: 0 });
      }
      for (const row of rows)
        if (row.user_id === this.user && change.deleted?.includes(row.id)) row._del = ++this.clock;
    }
  }

  private entry(userId: string, id: string) {
    return this.rows.transactions.find((r) => r.user_id === userId && r.id === id && !r._del);
  }

  private statusOf(r: Row) {
    if (r.status !== 'pending') return r.status;
    if (!this.entry(r.user_id, r.entry_id)) return 'cancelled';
    return r.expires_at <= Date.now() + this.offsetMs ? 'expired' : 'pending';
  }

  private newer(r: Row) {
    return this.requests
      .filter((e) => e.user_id === r.user_id && e.entry_id === r.entry_id && e.created_at > r.created_at)
      .map((e) => this.statusOf(e));
  }

  private acceptedAsIs(userId: string, id: string) {
    const entry = this.entry(userId, id);
    const last = this.requests.filter((r) => r.user_id === userId && r.entry_id === id && r.status === 'accepted').pop();
    const same =
      last && entry && last.amount === entry.amount && last.direction === entry.direction &&
      last.occurred_at === entry.occurred_at && last.note === (entry.note || null);
    return same ? last : undefined;
  }

  create_entry_request({ p_entry_id: id }: any) {
    if (id.startsWith('request-')) throw Object.assign(new Error('invalid entry'), { code: '22023' });
    const entry = this.entry(this.user!, id);
    if (!entry) throw Object.assign(new Error('entry not found'), { code: 'P0002' });
    this.cancel_entry_request({ p_entry_id: id });
    const accepted = this.acceptedAsIs(this.user!, id);
    if (accepted) return { token: accepted.token };
    const n = this.requests.length + 1;
    const { amount, direction, note, occurred_at } = entry;
    const token = String(n).repeat(48).slice(0, 48);
    this.requests.push({
      id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      user_id: this.user, entry_id: id, token, amount, direction, note: note || null, occurred_at,
      status: 'pending', created_at: Date.now() + n, responded_at: null,
      expires_at: Date.now() + this.offsetMs + 30 * DAY,
    });
    return { token };
  }

  cancel_entry_request({ p_entry_id: id }: any) {
    for (const r of this.requests)
      if (r.user_id === this.user && r.entry_id === id && r.status === 'pending') r.status = 'cancelled';
  }

  list_my_entry_requests() {
    const latest = new Map<string, Row>();
    for (const r of this.requests) {
      if (r.user_id !== this.user || !this.entry(r.user_id, r.entry_id)) continue;
      if (r.status !== 'cancelled' || !latest.has(r.entry_id)) latest.set(r.entry_id, r);
    }
    return [...latest.values()].map((r) => {
      const shown = this.statusOf(r) === 'pending' ? r : (this.acceptedAsIs(r.user_id, r.entry_id) ?? r);
      return { ...shown, status: this.statusOf(shown) };
    });
  }

  get_entry_request({ p_token: token }: any) {
    const r = this.requests.find((x) => x.token === token);
    if (!r) return { ok: false, reason: 'not_found' };
    const status = this.statusOf(r);
    if (status === 'cancelled' || status === 'expired') return { ok: true, status };
    return {
      ok: true, request_id: r.id, owner_name: this.names[r.user_id] ?? null, status,
      amount: r.amount, direction: r.direction, note: r.note, occurred_at: r.occurred_at,
      is_owner: r.user_id === this.user,
      replaces_accepted: this.requests.some(
        (e) => e.entry_id === r.entry_id && e.status === 'accepted' && e.created_at < r.created_at,
      ),
      replaced: this.newer(r).includes('accepted'),
      replacement_pending: this.newer(r).includes('pending'),
    };
  }

  respond_entry_request({ p_token: token, p_accept: accept }: any) {
    const r = this.requests.find((x) => x.token === token);
    if (r && r.user_id === this.user) return { ok: false, reason: 'own_request' };
    if (r && this.statusOf(r) === 'pending')
      Object.assign(r, { status: accept ? 'accepted' : 'rejected', responded_at: Date.now() });
    return this.get_entry_request({ p_token: token });
  }

  count = (name: string) => this.calls.filter((call) => call === name).length;
}

let cloud: FakeCloud;
let tree: ReactTestRenderer | null = null;
let openedUrl: jest.SpyInstance;
let canOpen: jest.SpyInstance;
let shared: jest.SpyInstance;

const settle = async () => {
  for (let i = 0; i < 12; i++) await act(async () => void (await new Promise<void>((r) => setImmediate(() => r()))));
};
const until = async (done: () => boolean) => {
  for (let i = 0; i < 40 && !done(); i++) await settle();
  expect(done()).toBe(true);
};
const people = () => usePeopleStore.getState().people;
const entries = () => people().flatMap((p) => p.entries);
const text = () => JSON.stringify(tree!.toJSON());
const pressable = (match: (props: Row) => boolean) =>
  tree!.root.findAll((n) => typeof n.props.onPress === 'function' && match(n.props))[0];
const byId = (id: string) => pressable((p) => p.testID === id);
const press = async (id: string) => {
  await act(async () => void byId(id).props.onPress());
  await settle();
};

function close() {
  act(() => tree?.unmount());
  tree = null;
}

async function device(user: string | null) {
  close();
  stopSync();
  await database.write(() => database.unsafeResetDatabase());
  useEntryRequestsStore.getState().clear();
  useDialogStore.setState({ visible: false, title: '', message: '' });
  cloud.user = user;
  startSync();
  await settle();
  await usePeopleStore.getState().hydrate();
}

async function openTimeline() {
  close();
  await act(async () => {
    tree = create(
      <PersonTimeline
        groups={groupEntriesByMonth(people()[0].entries)}
        personId={people()[0].id}
        todayKey="2026-12-28"
      />,
    );
  });
  await settle();
}

const openEntry = () =>
  act(async () => void pressable((p) => p.accessibilityHint === t('people.entry.openA11y')).props.onPress());

async function openLink(token: string) {
  close();
  mockToken = token;
  await act(async () => {
    tree = create(<EntryRequestScreen />);
  });
  await settle();
}

async function zainRecords(direction: 'gave' | 'received' = 'gave', amount = 50_000) {
  await device('zain');
  const id = await usePeopleStore.getState().addPerson('Areesh', '03001234567');
  await usePeopleStore.getState().addEntry(id, { amount, direction, note: 'Food', occurredAt: new Date(WHEN) });
}

const sentLinks = () => [...openedUrl.mock.calls.map(([url]) => decodeURIComponent(url)), ...shared.mock.calls.map(([c]) => c.message)];

async function send() {
  await openTimeline();
  await openEntry();
  const before = sentLinks().length;
  await act(async () => void byId('option-request').props.onPress());
  await until(() => sentLinks().length > before);
  await settle();
  return sentLinks().pop()!.match(/#r=([0-9a-f]{48})$/)![1] as string;
}

async function zainSends(direction: 'gave' | 'received' = 'gave') {
  await zainRecords(direction);
  return send();
}

async function acceptAsNewPerson(button = 'request-accept') {
  await press(button);
  await press('incoming-person-confirm');
}

const browserAnswers = async (token: string, accept: boolean) => {
  const user = cloud.user;
  cloud.user = null;
  const { data } = await cloud.rpc('respond_entry_request', { p_token: token, p_accept: accept });
  cloud.user = user;
  return data.status;
};

beforeEach(() => {
  jest.clearAllMocks();
  cloud = new FakeCloud();
  mockRpc = cloud.rpc;
  mockLocalAuth = false;
  (useAppFlowStore as any).setState({ isSignedIn: true });
  useSettingsStore.setState({ language: 'en' });
  useProfileStore.setState({ name: 'Zain' });
  canOpen = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  openedUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  shared = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
});
afterEach(() => {
  close();
  stopSync();
  jest.restoreAllMocks();
});

describe('sender', () => {
  it('sends the synced entry on WhatsApp, shows it pending and leaves the entry alone', async () => {
    await zainRecords();
    const before = entries();
    const token = await send();
    expect(openedUrl.mock.calls[0][0]).toMatch(/^https:\/\/wa\.me\/923001234567\?text=/);
    expect(sentLinks()[0]).toContain(`${SHARE_BASE_URL}/#r=${token}`);
    expect(shared).not.toHaveBeenCalled();
    expect(cloud.requests).toMatchObject([{ token, amount: 50_000, direction: 'gave', note: 'Food', occurred_at: WHEN }]);
    await openTimeline();
    expect(text()).toContain(t('requests.state.pending', { name: 'Areesh' }));
    expect(entries()).toEqual(before);
  });

  it.each([
    ['WhatsApp is missing', () => canOpen.mockResolvedValue(false)],
    ['WhatsApp fails to open', () => openedUrl.mockRejectedValue(new Error('no handler'))],
  ])('falls back to the share sheet when %s', async (_case, breakWhatsApp) => {
    await zainRecords();
    breakWhatsApp();
    openedUrl.mockClear();
    await openTimeline();
    await openEntry();
    await act(async () => void byId('option-request').props.onPress());
    await until(() => shared.mock.calls.length === 1);
    expect(shared.mock.calls[0][0].message).toContain(`/#r=${cloud.requests[0].token}`);
    expect(useDialogStore.getState().visible).toBe(false);
  });

  it('falls back to the share sheet when the person has no phone number', async () => {
    await device('zain');
    const id = await usePeopleStore.getState().addPerson('Areesh');
    await usePeopleStore.getState().addEntry(id, { amount: 100, direction: 'gave', occurredAt: new Date(WHEN) });
    await send();
    expect(openedUrl).not.toHaveBeenCalled();
    expect(shared).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, 'requests.state.accepted'],
    [false, 'requests.state.rejected'],
  ])('sees the answer (accepted: %s) without any change to the entry', async (accept, label) => {
    const token = await zainSends();
    const before = entries();
    await browserAnswers(token, accept);
    await openTimeline();
    expect(text()).toContain(t(label, { name: 'Areesh' }));
    expect(entries()).toEqual(before);
    await openEntry();
    expect(byId('option-edit')).toBeDefined();
    expect(byId('option-delete')).toBeDefined();
  });

  it.each([true, false, null])('shows an edited entry as out of date (answered: %s) and can send new figures', async (answer) => {
    const token = await zainSends();
    if (answer !== null) await browserAnswers(token, answer);
    const [person] = people();
    await usePeopleStore.getState().updateEntry(person.id, person.entries[0].id, {
      amount: 60_000, direction: 'gave', note: 'Food', occurredAt: WHEN,
    });
    await openTimeline();
    expect(text()).toContain(t('requests.state.stale'));
    expect(text()).not.toContain(t('requests.state.accepted', { name: 'Areesh' }));
    const next = await send();
    expect(next).not.toBe(token);
    expect(cloud.requests[1]).toMatchObject({ token: next, amount: 60_000, status: 'pending' });
    expect(cloud.requests[0]).toMatchObject({
      amount: 50_000, status: answer === null ? 'cancelled' : answer ? 'accepted' : 'rejected',
    });
    await openTimeline();
    expect(text()).toContain(t('requests.state.pending', { name: 'Areesh' }));
    if (answer === null) expect(await browserAnswers(token, true)).toBe('cancelled');
  });

  it('can send again after the request expired', async () => {
    const token = await zainSends();
    cloud.offsetMs = 31 * DAY;
    await openTimeline();
    expect(text()).toContain(t('requests.state.expired'));
    expect(await send()).not.toBe(token);
    await openTimeline();
    expect(text()).toContain(t('requests.state.pending', { name: 'Areesh' }));
  });

  it('cancels a pending request, which the recipient can no longer accept', async () => {
    const token = await zainSends();
    await openTimeline();
    await openEntry();
    await press('option-requestCancel');
    expect(text()).not.toContain(t('requests.state.pending', { name: 'Areesh' }));
    expect(entries()).toHaveLength(1);
    await device('areesh');
    await openLink(token);
    expect(text()).toContain(t('requests.cancelled'));
    expect(byId('request-accept')).toBeUndefined();
  });

  it('cannot answer the request by opening the link', async () => {
    const token = await zainSends();
    await openLink(token);
    expect(text()).toContain(t('requests.ownTitle'));
    expect(byId('request-accept')).toBeUndefined();
    expect(byId('request-reject')).toBeUndefined();
    expect(cloud.requests[0].status).toBe('pending');
  });
});

describe('recipient', () => {
  it.each([
    ['gave', 'received', -50_000, 'requests.youOwe'],
    ['received', 'gave', 50_000, 'requests.owesYou'],
  ] as const)('accepts an entry the sender %s as %s', async (sent, mine, balance, words) => {
    const token = await zainSends(sent);
    await device('areesh');
    await openLink(token);
    expect(text()).toContain(t(words, { name: 'Zain', amount: formatAmount(50_000) }));
    await acceptAsNewPerson();
    expect(people()).toMatchObject([{ name: 'Zain' }]);
    expect(entries()).toMatchObject([{ amount: 50_000, direction: mine, note: 'Food', occurredAt: WHEN }]);
    expect(calculateBalance(entries())).toBe(balance);
    expect(text()).toContain(t('requests.added'));
    expect(cloud.requests[0].status).toBe('accepted');
  });

  it('adds the entry once through a double tap, reopening and a fresh device', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await press('request-accept');
    const confirm = byId('incoming-person-confirm').props.onPress;
    await act(async () => {
      confirm();
      confirm();
    });
    await settle();
    await openLink(token);
    expect(text()).toContain(t('requests.alreadyAdded'));
    expect(byId('request-add')).toBeUndefined();
    await act(async () => syncNow());
    expect(cloud.rows.transactions.filter((r) => r.user_id === 'areesh')).toHaveLength(1);
    await device('areesh');
    await openLink(token);
    expect(text()).toContain(t('requests.alreadyAdded'));
    expect(entries()).toHaveLength(1);
    expect(people()).toHaveLength(1);
  });

  it('rejects after confirmation and adds nothing', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await press('request-reject');
    expect(cloud.requests[0].status).toBe('pending');
    await act(async () => useDialogStore.getState().confirm());
    await settle();
    expect(cloud.requests[0].status).toBe('rejected');
    expect(text()).toContain(t('requests.rejected'));
    expect(people()).toHaveLength(0);
  });

  it.each([
    ['accept', false, 'requests.rejected'],
    ['reject', true, 'requests.accepted'],
  ])('keeps the first answer when this device tries to %s later', async (late, first, label) => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await browserAnswers(token, first);
    if (late === 'accept') await acceptAsNewPerson();
    else {
      await press('request-reject');
      await act(async () => useDialogStore.getState().confirm());
      await settle();
    }
    expect(text()).toContain(t(label));
    expect(cloud.requests[0].status).toBe(first ? 'accepted' : 'rejected');
    expect(entries()).toHaveLength(0);
  });

  it('adds an entry accepted in the browser exactly once in the app', async () => {
    const token = await zainSends();
    expect(await browserAnswers(token, true)).toBe('accepted');
    await device('areesh');
    await openLink(token);
    expect(text()).toContain(t('requests.accepted'));
    await acceptAsNewPerson('request-add');
    expect(entries()).toMatchObject([{ amount: 50_000, direction: 'received' }]);
    await openLink(token);
    expect(byId('request-add')).toBeUndefined();
    expect(entries()).toHaveLength(1);
    expect(cloud.count('respond_entry_request')).toBe(1);
  });

  it('finishes after the answer was saved on the server but not on the phone', async () => {
    const token = await zainSends();
    await device('areesh');
    await usePeopleStore.getState().addPerson('Zain');
    await openLink(token);
    await press('request-accept');
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(database, 'write').mockRejectedValueOnce(new Error('disk full'));
    await press('incoming-person-confirm');
    expect(cloud.requests[0].status).toBe('accepted');
    expect(entries()).toHaveLength(0);
    expect(useDialogStore.getState().title).toBe(t('requests.addFailed'));
    await openLink(token);
    await acceptAsNewPerson('request-add');
    expect(entries()).toHaveLength(1);
    expect(people()).toHaveLength(1);
    expect(cloud.count('respond_entry_request')).toBe(1);
  });

  it('adds once when the reply to an accepted answer was lost', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    cloud.override.respond_entry_request = (run) => {
      run();
      throw new Error('Network request failed');
    };
    await acceptAsNewPerson();
    expect(useDialogStore.getState().title).toBe(t('requests.answerFailed'));
    expect(entries()).toHaveLength(0);
    delete cloud.override.respond_entry_request;
    await press('incoming-person-confirm');
    expect(entries()).toHaveLength(1);
    expect(people()).toHaveLength(1);
  });

  it('still sees the figures that were sent after the sender edits the entry', async () => {
    const token = await zainSends();
    const [person] = people();
    await usePeopleStore.getState().updateEntry(person.id, person.entries[0].id, {
      amount: 90_000, direction: 'received', note: 'Changed', occurredAt: WHEN + DAY,
    });
    await openTimeline();
    await device('areesh');
    await openLink(token);
    await acceptAsNewPerson();
    expect(entries()).toMatchObject([{ amount: 50_000, direction: 'received', note: 'Food', occurredAt: WHEN }]);
    await device('zain');
    cloud.rows.transactions.find((r) => r.user_id === 'zain')!.amount = 90_000;
    await device('zain');
    await openTimeline();
    expect(text()).toContain(t('requests.state.stale'));
    expect(text()).not.toContain(t('requests.state.accepted', { name: 'Areesh' }));
  });

  it('cannot answer after the sender deleted the entry', async () => {
    const token = await zainSends();
    const [person] = people();
    await usePeopleStore.getState().deleteEntry(person.id, person.entries[0].id);
    stopSync();
    startSync();
    await until(() => cloud.rows.transactions[0]._del > 0);
    await device('areesh');
    await openLink(token);
    expect(text()).toContain(t('requests.cancelled'));
    expect(byId('request-accept')).toBeUndefined();
    expect(await browserAnswers(token, true)).toBe('cancelled');
  });

  it('learns that the request expired while the screen was open', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    cloud.offsetMs = 31 * DAY;
    await acceptAsNewPerson();
    expect(text()).toContain(t('requests.expired'));
    expect(people()).toHaveLength(0);
  });

  it('is told to delete the earlier entry when a changed one replaces it', async () => {
    const token = await zainSends();
    await browserAnswers(token, true);
    const [person] = people();
    await usePeopleStore.getState().updateEntry(person.id, person.entries[0].id, {
      amount: 60_000, direction: 'gave', note: 'Food', occurredAt: WHEN,
    });
    const next = await send();
    await device('areesh');
    await openLink(token);
    expect(text()).not.toContain(t('requests.replacesAccepted'));
    await openLink(next);
    expect(text()).toContain(t('requests.replacesAccepted'));
  });
});

describe('an accepted request with newer figures', () => {
  async function bothSent(newAnswer: boolean | null) {
    const old = await zainSends();
    await browserAnswers(old, true);
    const [person] = people();
    await usePeopleStore.getState().updateEntry(person.id, person.entries[0].id, {
      amount: 60_000, direction: 'gave', note: 'Food', occurredAt: WHEN,
    });
    const next = await send();
    if (newAnswer !== null) await browserAnswers(next, newAnswer);
    await device('areesh');
    return { old, next };
  }

  it('counts only the corrected figures when the new link is opened before the old one', async () => {
    const { old, next } = await bothSent(null);
    await openLink(next);
    await acceptAsNewPerson();
    await openLink(old);
    expect(text()).toContain(t('requests.acceptedOnly'));
    expect(text()).toContain(t('requests.replaced'));
    expect(byId('request-add')).toBeUndefined();
    expect(byId('request-accept')).toBeUndefined();
    expect(entries()).toMatchObject([{ amount: 60_000, direction: 'received' }]);
    expect(calculateBalance(entries())).toBe(-60_000);
  });

  it('does not offer the old figures when both were accepted in the browser', async () => {
    const { old, next } = await bothSent(true);
    await openLink(old);
    expect(byId('request-add')).toBeUndefined();
    await openLink(next);
    await acceptAsNewPerson('request-add');
    expect(calculateBalance(entries())).toBe(-60_000);
  });

  it('adds nothing from an old link that was open while the new one was accepted', async () => {
    const { old, next } = await bothSent(null);
    await openLink(old);
    expect(text()).toContain(t('requests.replacementPending'));
    await press('request-add');
    await browserAnswers(next, true);
    await press('incoming-person-confirm');
    expect(entries()).toHaveLength(0);
    expect(people()).toHaveLength(0);
    expect(text()).toContain(t('requests.replaced'));
  });

  it('still shows that the old entry was added after the new one is accepted', async () => {
    const { old, next } = await bothSent(null);
    await openLink(old);
    await acceptAsNewPerson('request-add');
    await openLink(next);
    expect(text()).toContain(t('requests.replacesAccepted'));
    await browserAnswers(next, true);
    await openLink(old);
    expect(text()).toContain(t('requests.alreadyAdded'));
    expect(text()).toContain(t('requests.replacedAdded'));
    expect(entries()).toMatchObject([{ amount: 50_000 }]);
  });

  it('can still add the accepted figures when the new ones were rejected', async () => {
    const { old } = await bothSent(false);
    await openLink(old);
    expect(text()).not.toContain(t('requests.replaced'));
    expect(text()).not.toContain(t('requests.replacementPending'));
    await acceptAsNewPerson('request-add');
    expect(entries()).toMatchObject([{ amount: 50_000 }]);
  });
});

describe('an entry edited around sending', () => {
  const edit = (amount: number) => {
    const [person] = people();
    return usePeopleStore.getState().updateEntry(person.id, person.entries[0].id, {
      amount, direction: 'gave', note: 'Food', occurredAt: WHEN,
    });
  };

  it('sends the newest figures when the entry is edited during the upload', async () => {
    await zainRecords();
    let edited = false;
    cloud.override.push_changes = async (run) => {
      run();
      if (edited || !cloud.rows.transactions.length) return;
      edited = true;
      await edit(60_000);
    };
    await send();
    expect(edited).toBe(true);
    expect(entries()).toMatchObject([{ amount: 60_000 }]);
    expect(cloud.requests).toMatchObject([{ amount: 60_000 }]);
  });

  const upload = () => act(async () => syncNow());

  async function correctThenPutBack(end: (token: string) => unknown) {
    const accepted = await zainSends();
    await browserAnswers(accepted, true);
    await edit(60_000);
    const correction = await send();
    expect(correction).not.toBe(accepted);
    await end(correction);
    await edit(50_000);
    await upload();
    await openTimeline();
    return { accepted, correction };
  }

  it.each([
    ['rejected', (token: string) => browserAnswers(token, false)],
    ['expired', (token: string) => void (cloud.requests.find((r) => r.token === token)!.expires_at = 0)],
  ])('is accepted again when the figures are put back after a %s correction', async (_case, end) => {
    const { accepted } = await correctThenPutBack(end);
    expect(text()).toContain(t('requests.state.accepted', { name: 'Areesh' }));
    await openEntry();
    expect(byId('option-request')).toBeUndefined();
    expect((await cloud.rpc('create_entry_request', { p_entry_id: entries()[0].id })).data).toEqual({ token: accepted });
  });

  it('never lets the recipient add the same money twice after a rejected correction', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await acceptAsNewPerson();
    await upload();
    await device('zain');
    await edit(60_000);
    await browserAnswers(await send(), false);
    await openTimeline();
    expect(text()).toContain(t('requests.state.rejected', { name: 'Areesh' }));
    await edit(50_000);
    const again = await send();
    expect(again).toBe(token);
    await device('areesh');
    await openLink(again);
    expect(text()).toContain(t('requests.alreadyAdded'));
    expect(byId('request-accept')).toBeUndefined();
    expect(calculateBalance(entries())).toBe(-50_000);
    expect(cloud.rows.transactions.filter((r) => r.user_id === 'areesh')).toHaveLength(1);
  });

  it('keeps a waiting correction cancellable when the figures are put back', async () => {
    const { correction } = await correctThenPutBack(() => undefined);
    expect(text()).toContain(t('requests.state.stale'));
    await openEntry();
    await press('option-requestCancel');
    expect(text()).toContain(t('requests.state.accepted', { name: 'Areesh' }));
    expect(await browserAnswers(correction, true)).toBe('cancelled');
  });

  it('can cancel a pending request after an edit', async () => {
    const token = await zainSends();
    await edit(60_000);
    await openTimeline();
    await openEntry();
    await press('option-requestCancel');
    expect(await browserAnswers(token, true)).toBe('cancelled');
  });
});

describe('regressions', () => {
  const sync = () => act(async () => syncNow());
  const openPerson = async (name: string) => {
    close();
    const person = people().find((p) => p.name === name)!;
    await act(async () => {
      tree = create(
        <PersonTimeline groups={groupEntriesByMonth(person.entries)} personId={person.id} todayKey="2026-12-28" />,
      );
    });
    await settle();
  };
  const expectNothingRevealed = () => {
    for (const secret of ['Food', 'Zain', formatAmount(50_000)]) expect(text()).not.toContain(secret);
    for (const id of ['request-accept', 'request-reject', 'request-add']) expect(byId(id)).toBeUndefined();
  };

  it.each([
    ['cancelled', 'requests.cancelled', () => cloud.cancel_entry_request({ p_entry_id: cloud.requests[0].entry_id })],
    ['deleted', 'requests.cancelled', () => void (cloud.rows.transactions[0]._del = ++cloud.clock)],
    ['replaced', 'requests.cancelled', () => void cloud.create_entry_request({ p_entry_id: cloud.requests[0].entry_id })],
    ['expired', 'requests.expired', () => void (cloud.offsetMs = 31 * DAY)],
  ])('reveals no figures, note or sender once the request is %s', async (_case, label, end) => {
    const token = await zainSends();
    end();
    await device('areesh');
    await openLink(token);
    expect(text()).toContain(t(label));
    expectNothingRevealed();
  });

  it('moves an entry added to the wrong person by deleting it and opening the link again', async () => {
    const token = await zainSends();
    await device('areesh');
    await usePeopleStore.getState().addPerson('Zain');
    const wrong = await usePeopleStore.getState().addPerson('Wrong person');
    await openLink(token);
    await press('request-accept');
    await press(`incoming-person-${wrong}`);
    await press('incoming-person-confirm');
    await sync();
    const [added] = entries();
    expect(people().find((p) => p.id === wrong)!.entries).toEqual([added]);
    await act(async () => usePeopleStore.getState().deleteEntry(wrong, added.id));
    await sync();
    await openLink(token);
    await acceptAsNewPerson('request-add');
    await sync();
    await sync();
    await act(async () => usePeopleStore.getState().hydrate());
    expect(people().find((p) => p.name === 'Zain')!.entries).toMatchObject([{ id: added.id, amount: 50_000, direction: 'received' }]);
    expect(entries()).toHaveLength(1);
    expect(cloud.rows.transactions.filter((r) => r.user_id === 'areesh' && !r._del)).toHaveLength(1);
  });

  it('does not offer to send an accepted entry back to the person who sent it', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await acceptAsNewPerson();
    await sync();
    await openPerson('Zain');
    await until(() => useEntryRequestsStore.getState().available);
    await openEntry();
    expect(byId('option-request')).toBeUndefined();
    expect(byId('option-requestCancel')).toBeUndefined();
    expect(byId('option-edit')).toBeDefined();
    expect(cloud.requests).toHaveLength(1);
  });

  it.each([
    [true, 'requests.state.accepted'],
    [null, 'requests.state.pending'],
  ])('keeps the request (answered: %s) when the sender undoes a synced deletion', async (answer, label) => {
    const token = await zainSends();
    if (answer) await browserAnswers(token, answer);
    const [person] = people();
    const [entry] = person.entries;
    await usePeopleStore.getState().deleteEntry(person.id, entry.id);
    await sync();
    expect(cloud.rows.transactions[0]._del).toBeGreaterThan(0);
    await usePeopleStore.getState().restoreEntry(person.id, entry);
    await sync();
    await sync();
    await usePeopleStore.getState().hydrate();
    expect(entries()).toMatchObject([{ id: entry.id, amount: 50_000 }]);
    await openTimeline();
    expect(text()).toContain(t(label, { name: 'Areesh' }));
    await openEntry();
    expect(byId('option-request') === undefined).toBe(answer === true);
    await device('areesh');
    await openLink(token);
    expect(byId(answer ? 'request-add' : 'request-accept')).toBeDefined();
  });

  const backUpAndRestore = async () => {
    await sync();
    mockPicked = JSON.stringify(await createBackupPayload());
    await act(async () => void (await importBackup()));
    await sync();
    await sync();
  };

  it.each([
    [true, 'requests.state.accepted'],
    [null, 'requests.state.pending'],
  ])('keeps the request (answered: %s) when the sender restores a backup', async (answer, label) => {
    const token = await zainSends();
    if (answer) await browserAnswers(token, answer);
    const [{ id }] = entries();
    await backUpAndRestore();
    expect(entries()).toMatchObject([{ id, amount: 50_000 }]);
    await openTimeline();
    expect(text()).toContain(t(label, { name: 'Areesh' }));
    await openEntry();
    expect(byId('option-request') === undefined).toBe(answer === true);
    await device('areesh');
    await openLink(token);
    expect(byId(answer ? 'request-add' : 'request-accept')).toBeDefined();
  });

  it('recognises the added entry after the recipient restores a backup', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await acceptAsNewPerson();
    await backUpAndRestore();
    await openLink(token);
    expect(text()).toContain(t('requests.alreadyAdded'));
    expect(byId('request-add')).toBeUndefined();
    expect(entries()).toHaveLength(1);
    await openPerson('Zain');
    await until(() => useEntryRequestsStore.getState().available);
    await openEntry();
    expect(byId('option-request')).toBeUndefined();
    await device('areesh');
    expect(entries()).toMatchObject([{ amount: 50_000, direction: 'received' }]);
  });

  it('can add the entry once after the recipient restores a backup made before accepting', async () => {
    const token = await zainSends();
    await device('areesh');
    await usePeopleStore.getState().addPerson('Zain');
    mockPicked = JSON.stringify(await createBackupPayload());
    await openLink(token);
    await acceptAsNewPerson();
    await sync();
    await act(async () => void (await importBackup()));
    await sync();
    expect(entries()).toEqual([]);
    await openLink(token);
    await acceptAsNewPerson('request-add');
    await sync();
    await sync();
    await device('areesh');
    expect(entries()).toMatchObject([{ amount: 50_000, direction: 'received' }]);
    expect(people()).toHaveLength(1);
    await openLink(token);
    expect(text()).toContain(t('requests.alreadyAdded'));
  });

  it('recognises the added entry after the recipient undoes a synced deletion', async () => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    await acceptAsNewPerson();
    await sync();
    const [person] = people();
    const [entry] = person.entries;
    await act(async () => usePeopleStore.getState().deleteEntry(person.id, entry.id));
    await sync();
    await act(async () => usePeopleStore.getState().restoreEntry(person.id, entry));
    await sync();
    await act(async () => usePeopleStore.getState().hydrate());
    await openLink(token);
    expect(text()).toContain(t('requests.alreadyAdded'));
    expect(byId('request-add')).toBeUndefined();
    expect(entries()).toHaveLength(1);
  });

  it.each([
    ['gave', 'people.row.a11yYouOwe'],
    ['received', 'people.row.a11yOwesYou'],
  ] as const)('says who owes whom in the words the People list uses in Roman Urdu (sender %s)', async (sent, listKey) => {
    const token = await zainSends(sent);
    useSettingsStore.setState({ language: 'ur' });
    await device('areesh');
    await openLink(token);
    const words = t(listKey, { name: 'Zain', amount: formatAmount(50_000) });
    expect(text().toLowerCase()).toContain(words.toLowerCase());
  });
});

describe('malformed server responses', () => {
  const broken: [string, unknown][] = [
    ['null', null],
    ['text', 'oops'],
    ['an empty list', []],
    ['a missing id', { ok: true, status: 'pending', amount: 1, direction: 'gave', occurred_at: 1 }],
    ['a text amount', { ok: true, request_id: '00000000-0000-4000-8000-000000000001', status: 'pending', amount: '500', direction: 'gave', occurred_at: 1 }],
    ['an unknown status', { ok: true, request_id: '00000000-0000-4000-8000-000000000001', status: 'maybe', amount: 1, direction: 'gave', occurred_at: 1 }],
  ];

  it.each(broken)('shows a load failure with retry for %s', async (_case, value) => {
    const token = await zainSends();
    await device('areesh');
    cloud.override.get_entry_request = () => value;
    await openLink(token);
    expect(text()).toContain(t('requests.loadFailedTitle'));
    expect(byId('request-accept')).toBeUndefined();
    delete cloud.override.get_entry_request;
    await act(async () => void pressable((p) => p.label === t('common.retry')).props.onPress());
    await settle();
    expect(byId('request-accept')).toBeDefined();
  });

  it.each(broken)('adds nothing when the answer comes back as %s, then recovers', async (_case, value) => {
    const token = await zainSends();
    await device('areesh');
    await openLink(token);
    cloud.override.respond_entry_request = (run) => {
      run();
      return value;
    };
    await acceptAsNewPerson();
    expect(people()).toHaveLength(0);
    expect(useDialogStore.getState().title).toBe(t('requests.answerFailed'));
    delete cloud.override.respond_entry_request;
    await press('incoming-person-confirm');
    expect(entries()).toHaveLength(1);
  });

  it.each(broken)('keeps the timeline working when the sent list is %s', async (_case, value) => {
    await zainSends();
    cloud.override.list_my_entry_requests = () => value;
    await openTimeline();
    expect(text()).toContain('Food');
    await openEntry();
    expect(byId('option-edit')).toBeDefined();
    expect(useDialogStore.getState().visible).toBe(false);
  });
});

describe('feature not available', () => {
  async function expectHidden() {
    await openTimeline();
    expect(text()).toContain('Food');
    await openEntry();
    expect(byId('option-request')).toBeUndefined();
    expect(byId('option-requestCancel')).toBeUndefined();
    expect(byId('option-edit')).toBeDefined();
    expect(byId('option-delete')).toBeDefined();
    expect(useDialogStore.getState().visible).toBe(false);
  }

  it('is hidden on a server without the migration while sync keeps working', async () => {
    cloud.migrated = false;
    await zainRecords();
    await expectHidden();
    stopSync();
    startSync();
    await until(() => cloud.rows.transactions.length === 1);
  });

  it('is hidden on a local-only account and never calls the server', async () => {
    mockLocalAuth = true;
    await zainRecords();
    await expectHidden();
    expect(cloud.calls).toEqual([]);
  });

  it('is hidden while signed out', async () => {
    await zainRecords();
    (useAppFlowStore as any).setState({ isSignedIn: false });
    await expectHidden();
  });

  it('points a link opened on a local-only account to the browser', async () => {
    mockLocalAuth = true;
    await device('areesh');
    await openLink('1'.repeat(48));
    expect(text()).toContain(t('requests.unavailableBody'));
    expect(useDialogStore.getState().visible).toBe(false);
  });
});

it('runs the whole exchange in Roman Urdu', async () => {
  useSettingsStore.setState({ language: 'ur' });
  const token = await zainSends();
  await openTimeline();
  expect(text()).toContain('Pending, Areesh ne jawab nahi diya');
  await device('areesh');
  await openLink(token);
  expect(text()).toContain('Zain ne aap ko yeh entry bheji hai');
  expect(text()).toContain('Accept karein');
  expect(text()).not.toMatch(/requests\.[a-z]/i);
  await acceptAsNewPerson();
  expect(text()).toContain('Aap ke TabKeep mein add ho gayi.');
  await device('zain');
  await openTimeline();
  expect(text()).toContain('Areesh ne accept kiya');
  expect(text()).not.toMatch(/requests\.[a-z]/i);
});
