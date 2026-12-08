jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-linking', () => ({ createURL: (p: string) => `tabkeep://${p}` }));
jest.mock('../lib/sync', () => ({ startSync: jest.fn(), stopSync: jest.fn() }));
jest.mock('../lib/dataOwner', () => ({
  claimLocalData: jest.fn(async () => {}),
  LocalDataKeptError: class extends Error {},
}));
jest.mock('../lib/supabase', () => ({
  auth: {
    getSession: jest.fn(() => new Promise(() => {})),
    onAuthStateChange: jest.fn(),
    signUp: jest.fn(),
    signInWithPassword: jest.fn(),
    resetPasswordForEmail: jest.fn(),
    setSession: jest.fn(),
    updateUser: jest.fn(),
    signOut: jest.fn(),
  },
}));

import { auth } from '../lib/supabase';
import { NETWORK_ERROR, SESSION_RESTORE_TIMEOUT_MS, useAppFlowStore } from '../store/useAppFlowStore';

const mocked = auth as unknown as Record<string, jest.Mock>;

describe('useAppFlowStore auth resilience', () => {
  it('marks auth ready after timeout when getSession hangs', () => {
    jest.useFakeTimers();
    jest.isolateModules(() => {
      const { useAppFlowStore: store } = require('../store/useAppFlowStore');
      expect(store.getState().authReady).toBe(false);
      jest.advanceTimersByTime(SESSION_RESTORE_TIMEOUT_MS + 10);
      expect(store.getState().authReady).toBe(true);
    });
    jest.useRealTimers();
  });

  it('returns friendly errors instead of throwing on network failure', async () => {
    const boom = new TypeError('Network request failed');
    mocked.signInWithPassword.mockRejectedValue(boom);
    mocked.signUp.mockRejectedValue(boom);
    mocked.resetPasswordForEmail.mockRejectedValue(boom);
    mocked.setSession.mockRejectedValue(boom);
    mocked.updateUser.mockRejectedValue(boom);
    const s = useAppFlowStore.getState();
    expect(await s.signIn('a@b.c', 'x')).toEqual({ error: NETWORK_ERROR });
    expect(await s.signUp('a@b.c', 'x')).toEqual({ error: NETWORK_ERROR, needsEmailConfirmation: false });
    expect(await s.sendPasswordResetEmail('a@b.c')).toEqual({ error: NETWORK_ERROR });
    expect(await s.beginPasswordRecovery('a', 'b')).toEqual({ error: NETWORK_ERROR });
    expect(useAppFlowStore.getState().passwordRecovery).toBe(false);
    expect(await s.updatePassword('pw')).toEqual({ error: NETWORK_ERROR });
  });
});
