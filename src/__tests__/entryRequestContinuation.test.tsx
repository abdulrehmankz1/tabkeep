import { act, create, ReactTestRenderer } from 'react-test-renderer';
import type { MockPerson } from '../data/mockPeople';

const mockPush = jest.fn();
let mockInitialUrl: string | null = null;
let mockEmit: ((event: { url: string }) => void) | null = null;

jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href) } }));
jest.mock('expo-linking', () => ({
  getInitialURL: () => Promise.resolve(mockInitialUrl),
  addEventListener: (_type: string, listener: typeof mockEmit) => {
    mockEmit = listener;
    return { remove: () => (mockEmit = null) };
  },
}));
jest.mock('../lib/shareLink', () => ({
  SHARE_BASE_URL: 'https://share.test',
  isShareAvailable: () => true,
}));
jest.mock('../db/repositories/people', () => ({ incomingEntryId: (id: string) => id }));

import { findMatchingPerson } from '../components/people/incomingPerson';
import {
  parseEntryRequestToken,
  useEntryRequestContinuation,
} from '../components/people/useEntryRequestContinuation';

const TOKEN = 'a'.repeat(48);
const LINK = `tabkeep://entry-request?token=${TOKEN}`;

function Probe({ ready, canOpen }: { ready: boolean; canOpen: boolean }) {
  useEntryRequestContinuation(ready, canOpen);
  return null;
}

let tree: ReactTestRenderer | null = null;
async function show(ready: boolean, canOpen: boolean) {
  const element = <Probe ready={ready} canOpen={canOpen} />;
  await act(async () => {
    if (tree) tree.update(element);
    else tree = create(element);
  });
  await act(async () => void jest.runOnlyPendingTimers());
}

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockInitialUrl = null;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

describe('parseEntryRequestToken', () => {
  it('reads the token from request links only', () => {
    expect(parseEntryRequestToken(LINK)).toBe(TOKEN);
    expect(parseEntryRequestToken(`tabkeep:///entry-request?x=1&token=${TOKEN}#h`)).toBe(TOKEN);
    expect(parseEntryRequestToken('tabkeep://entry-request')).toBeNull();
    expect(parseEntryRequestToken('tabkeep://entry-request?token=../person')).toBeNull();
    expect(parseEntryRequestToken(`tabkeep://reset-password?token=${TOKEN}`)).toBeNull();
  });
});

describe('useEntryRequestContinuation', () => {
  it('opens the request after sign-in, once', async () => {
    mockInitialUrl = LINK;
    await show(false, false);
    await show(true, false);
    expect(mockPush).not.toHaveBeenCalled();
    await show(true, true);
    expect(mockPush).toHaveBeenCalledWith(`/entry-request?token=${TOKEN}`);
    await show(true, false);
    await show(true, true);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('keeps a link that arrives while the sign-in screen is open', async () => {
    await show(true, false);
    act(() => mockEmit?.({ url: LINK }));
    await show(true, true);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('leaves the link to the router when already signed in', async () => {
    mockInitialUrl = LINK;
    await show(false, false);
    await show(true, true);
    act(() => mockEmit?.({ url: LINK }));
    await show(true, false);
    await show(true, true);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('findMatchingPerson', () => {
  const people = (...names: string[]): MockPerson[] =>
    names.map((name, i) => ({ id: `p${i}`, name, entries: [] }));

  it('matches ignoring case and spacing, then a unique shorter or longer form', () => {
    expect(findMatchingPerson(people('Ali', ' abdul  rehman'), 'Abdul Rehman')?.id).toBe('p1');
    expect(findMatchingPerson(people('Ali', 'Abdul'), 'Abdul Rehman')?.id).toBe('p1');
    expect(findMatchingPerson(people('Abdul Rehman'), 'Abdul')?.id).toBe('p0');
  });

  it('does not guess when the name is missing, different or ambiguous', () => {
    expect(findMatchingPerson(people('Ali'), null)).toBeUndefined();
    expect(findMatchingPerson(people('Abdul Karim'), 'Abdul Rehman')).toBeUndefined();
    expect(findMatchingPerson(people('Ali', 'ali'), 'Ali')).toBeUndefined();
    expect(findMatchingPerson(people('Alina'), 'Ali')).toBeUndefined();
  });
});
