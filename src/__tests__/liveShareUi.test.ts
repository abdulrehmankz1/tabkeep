import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = { duration: () => chain, easing: () => chain };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    Easing: { bezier: () => ({}) },
    FadeIn: chain,
    FadeOut: chain,
    SlideInDown: chain,
    SlideOutDown: chain,
    useReducedMotion: () => true,
    useSharedValue: (v: number) => ({ value: v, get: () => v, set: () => undefined }),
    useAnimatedStyle: () => ({}),
    withRepeat: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    cancelAnimation: () => undefined,
  };
});
const mockRpc = jest.fn();
let mockLocal = false;
jest.mock('../lib/supabase', () => ({
  get isLocalAuth() {
    return mockLocal;
  },
  get supabase() {
    return mockLocal ? null : { rpc: (...a: unknown[]) => mockRpc(...a) };
  },
}));
jest.mock('../lib/sync/syncEngine', () => ({ syncNow: jest.fn(() => Promise.resolve()) }));
jest.mock('../store/useAppFlowStore', () => {
  const { create: c } = require('zustand');
  return { useAppFlowStore: c(() => ({ isSignedIn: true })) };
});
jest.mock('../store/useProfileStore', () => {
  const { create: c } = require('zustand');
  return { useProfileStore: c(() => ({ name: 'Zain' })) };
});
jest.mock('../lib/whatsapp', () => ({ openWhatsApp: jest.fn(() => Promise.resolve(true)) }));

import { LiveShareSheet } from '../components/people/LiveShareSheet';
import { badgeKind, relativeTime, ViewingBadge } from '../components/people/ViewingBadge';
import { translate } from '../i18n';
import { ShareInfo } from '../lib/shareLink';
import { openWhatsApp } from '../lib/whatsapp';
import { useAppFlowStore } from '../store/useAppFlowStore';
import { useDialogStore } from '../store/useDialogStore';
import { useShareStore } from '../store/useShareStore';
import { useSyncStore } from '../store/useSyncStore';

const share = (o: Partial<ShareInfo> = {}): ShareInfo => ({
  personId: 'p1', token: 'tok', createdAt: 1, lastViewedAt: null, viewingUntil: null, viewing: false, viewCount: 0, active: true, ...o,
});

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}
const sheet = () =>
  createElement(LiveShareSheet, { visible: true, personId: 'p1', personName: 'Abdul', phone: '03001234567', onClose: jest.fn() });
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());

beforeEach(() => {
  mockLocal = false;
  mockRpc.mockReset();
  (useAppFlowStore as any).setState({ isSignedIn: true });
  useShareStore.setState({ shares: {} });
  useSyncStore.setState({ status: 'synced', pendingChanges: false });
});

describe('relativeTime / badgeKind', () => {
  const t = (k: string, p?: Record<string, string | number>) => translate('en', k, p);
  it('formats buckets', () => {
    const now = 1_000_000_000;
    expect(relativeTime(t, now - 5_000, now)).toBe('just now');
    expect(relativeTime(t, now - 5 * 60_000, now)).toBe('5 min ago');
    expect(relativeTime(t, now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(relativeTime(t, now - 2 * 86_400_000, now)).toBe('2 d ago');
  });
  it('classifies', () => {
    expect(badgeKind(undefined)).toBe('none');
    expect(badgeKind(share())).toBe('none');
    expect(badgeKind(share({ lastViewedAt: 5 }))).toBe('seen');
    expect(badgeKind(share({ viewing: true, lastViewedAt: 5 }))).toBe('viewing');
    expect(badgeKind(share({ viewing: true, active: false }))).toBe('none');
  });
});

describe('ViewingBadge', () => {
  it('shows viewing now', () => {
    expect(text(render(createElement(ViewingBadge, { share: share({ viewing: true }), name: 'Abdul' })))).toContain('Abdul is viewing now');
  });
  it('shows seen when not viewing', () => {
    expect(text(render(createElement(ViewingBadge, { share: share({ lastViewedAt: Date.now() }), name: 'Abdul' })))).toContain('Seen just now');
  });
  it('renders nothing without views', () => {
    expect(render(createElement(ViewingBadge, { share: share(), name: 'Abdul' })).toJSON()).toBeNull();
  });
});

describe('LiveShareSheet', () => {
  it('explains sign-in in local-auth mode without crashing', () => {
    mockLocal = true;
    const out = text(render(sheet()));
    expect(out).toContain('Sign in to share live');
    expect(out).not.toContain('Send on WhatsApp');
  });

  it('shows options but no stop when there is no link', () => {
    const out = text(render(sheet()));
    expect(out).toContain('Send on WhatsApp');
    expect(out).toContain('Share link');
    expect(out).not.toContain('Stop sharing');
  });

  it('shows active link info, view count and stop', () => {
    useShareStore.setState({ shares: { p1: share({ lastViewedAt: Date.now() - 5 * 60_000, viewCount: 4 }) } });
    const out = text(render(sheet()));
    expect(out).toContain('Link active · last seen 5 min ago');
    expect(out).toContain('4 views');
    expect(out).toContain('Stop sharing');
  });

  it('sends the existing link on WhatsApp', async () => {
    useShareStore.setState({ shares: { p1: share() } });
    const r = render(sheet());
    const btn = r.root.findAll((n) => n.props.testID === 'option-whatsapp' && typeof n.props.onPress === 'function')[0];
    await act(async () => {
      btn.props.onPress();
    });
    expect(openWhatsApp).toHaveBeenCalledWith('03001234567', expect.stringContaining('#t=tok'));
    expect(mockRpc).not.toHaveBeenCalledWith('create_share_link', expect.anything());
  });

  it('confirms before revoking', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    useShareStore.setState({ shares: { p1: share() } });
    const r = render(sheet());
    const btn = r.root.findAll((n) => n.props.testID === 'option-stop' && typeof n.props.onPress === 'function')[0];
    act(() => btn.props.onPress());
    const d = useDialogStore.getState();
    expect(d.visible).toBe(true);
    expect(d.destructive).toBe(true);
    expect(mockRpc).not.toHaveBeenCalled();
    await act(async () => {
      d.confirm();
    });
    expect(mockRpc).toHaveBeenCalledWith('revoke_share_link', { p_person_id: 'p1' });
  });
});
