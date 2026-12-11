import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

const mockSyncNow = jest.fn(() => Promise.resolve());
let mockLocalAuth = false;

jest.mock('../lib/sync/syncEngine', () => ({ syncNow: () => mockSyncNow() }), { virtual: true });
jest.mock('../lib/supabase', () => ({
  get isLocalAuth() {
    return mockLocalAuth;
  },
}));
jest.mock('../store/useAppFlowStore', () => {
  const { create } = require('zustand');
  return { useAppFlowStore: create(() => ({ isSignedIn: false })) };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (v: number) => ({ value: v }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withRepeat: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    cancelAnimation: () => {},
    Easing: { inOut: () => 0, ease: 0 },
  };
});

import { useAppFlowStore } from '../store/useAppFlowStore';
import { useSyncStore } from '../store/useSyncStore';
import { formatLastSynced, getSyncPillKind, isSyncDotVisible, SyncStatusPill } from '../components/SyncStatusPill';

function texts(node: ReactTestRenderer): string {
  return JSON.stringify(node.toJSON());
}

function render(): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(createElement(SyncStatusPill));
  });
  return r;
}

function setup(signedIn: boolean, status: 'idle' | 'syncing' | 'synced' | 'offline' | 'error', pending = false) {
  act(() => {
    useAppFlowStore.setState({ isSignedIn: signedIn });
    useSyncStore.setState({ status, pendingChanges: pending });
  });
}

describe('getSyncPillKind', () => {
  it('maps every state', () => {
    expect(getSyncPillKind(false, false, 'synced', false)).toBe('local');
    expect(getSyncPillKind(true, true, 'synced', false)).toBe('local');
    expect(getSyncPillKind(true, false, 'idle', false)).toBe('connecting');
    expect(getSyncPillKind(true, false, 'syncing', false)).toBe('syncing');
    expect(getSyncPillKind(true, false, 'synced', false)).toBe('synced');
    expect(getSyncPillKind(true, false, 'offline', false)).toBe('offline');
    expect(getSyncPillKind(true, false, 'offline', true)).toBe('offlinePending');
    expect(getSyncPillKind(true, false, 'error', false)).toBe('error');
  });
});

describe('formatLastSynced', () => {
  const now = new Date('2026-06-15T12:00:00').getTime();
  it('formats relative and absolute times', () => {
    expect(formatLastSynced(now - 10_000, now, 'en')).toBe('just now');
    expect(formatLastSynced(now - 5 * 60_000, now, 'en')).toBe('5 min ago');
    expect(formatLastSynced(now - 2 * 3600_000, now, 'en')).toBe('2 h ago');
    expect(formatLastSynced(now - 3 * 86400_000, now, 'en')).toMatch(/12 Jun 2026/);
  });
});

describe('SyncDot (SyncStatusPill)', () => {
  beforeEach(() => {
    mockLocalAuth = false;
    mockSyncNow.mockClear();
  });

  it.each([
    [true, 'offline', false, 'Offline'],
    [true, 'offline', true, 'Offline · will sync later'],
    [true, 'error', false, 'Sync failed'],
  ] as const)('signedIn=%s status=%s pending=%s shows %s', (signedIn, status, pending, label) => {
    setup(signedIn, status, pending);
    const r = render();
    expect(texts(r)).toContain(label);
    expect(r.root.findAllByProps({ testID: 'sync-pill-dot' }).length).toBeGreaterThan(0);
  });

  it.each([
    [true, 'syncing', false],
    [true, 'synced', false],
    [true, 'idle', false],
    [false, 'synced', false],
  ] as const)('hides for signedIn=%s status=%s', (signedIn, status, pending) => {
    setup(signedIn, status, pending);
    expect(render().toJSON()).toBeNull();
  });

  it('hides in local-auth mode', () => {
    mockLocalAuth = true;
    setup(true, 'offline');
    expect(render().toJSON()).toBeNull();
  });

  it('isSyncDotVisible only for offline, offline-pending and error', () => {
    expect(isSyncDotVisible('offline')).toBe(true);
    expect(isSyncDotVisible('offlinePending')).toBe(true);
    expect(isSyncDotVisible('error')).toBe(true);
    for (const k of ['local', 'connecting', 'syncing', 'synced'] as const) expect(isSyncDotVisible(k)).toBe(false);
  });

  it('syncs on press when the dot is shown', () => {
    setup(true, 'error');
    const r = render();
    act(() => r.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
    expect(mockSyncNow).toHaveBeenCalledTimes(1);
  });
});
