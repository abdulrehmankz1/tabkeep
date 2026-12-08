import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthSession, AuthUser } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { claimLocalData, LocalDataKeptError } from '../lib/dataOwner';
import { auth } from '../lib/supabase';
import { startSync, stopSync } from '../lib/sync';
import { useDialogStore } from './useDialogStore';

interface AppFlowState {
  hasOnboarded: boolean;
  session: AuthSession | null;
  user: AuthUser | null;
  isSignedIn: boolean;
  authReady: boolean;
  passwordRecovery: boolean;
  completeOnboarding: () => void;
  signUp: (email: string, password: string, name?: string) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  sendPasswordResetEmail: (email: string) => Promise<{ error: string | null }>;
  beginPasswordRecovery: (accessToken: string, refreshToken: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
}

export const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again.";
export const SESSION_RESTORE_TIMEOUT_MS = 8000;

function errorMessage(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  if (typeof message !== 'string' || /network|fetch|timed? ?out|failed to/i.test(message)) return NETWORK_ERROR;
  return message;
}

export const useAppFlowStore = create<AppFlowState>()(
  persist(
    (set) => ({
      hasOnboarded: false,
      session: null,
      user: null,
      isSignedIn: false,
      authReady: false,
      passwordRecovery: false,
      completeOnboarding: () => set({ hasOnboarded: true }),
      signUp: async (email, password, name) => {
        const fullName = name?.trim();
        try {
          const { data, error } = await auth.signUp({
            email,
            password,
            options: fullName ? { data: { full_name: fullName } } : undefined,
          });
          if (!error) set({ hasOnboarded: true });
          return { error: error?.message ?? null, needsEmailConfirmation: !error && !data.session };
        } catch (error) {
          return { error: errorMessage(error), needsEmailConfirmation: false };
        }
      },
      signIn: async (email, password) => {
        try {
          const { error } = await auth.signInWithPassword({ email, password });
          if (!error) set({ hasOnboarded: true });
          return { error: error?.message ?? null };
        } catch (error) {
          return { error: errorMessage(error) };
        }
      },
      signOut: async () => {
        let failed = false;
        try {
          failed = !!(await auth.signOut()).error;
        } catch {
          failed = true;
        }
        if (failed) await auth.signOut({ scope: 'local' }).catch(() => {});
        set({ passwordRecovery: false });
        await syncSession(null);
      },
      sendPasswordResetEmail: async (email) => {
        try {
          const { error } = await auth.resetPasswordForEmail(email, {
            redirectTo: Linking.createURL('reset-password'),
          });
          return { error: error?.message ?? null };
        } catch (error) {
          return { error: errorMessage(error) };
        }
      },
      beginPasswordRecovery: async (accessToken, refreshToken) => {
        set({ passwordRecovery: true });
        try {
          const { error } = await auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            set({ passwordRecovery: false });
            return { error: error.message };
          }
          return { error: null };
        } catch (error) {
          set({ passwordRecovery: false });
          return { error: errorMessage(error) };
        }
      },
      updatePassword: async (newPassword) => {
        try {
          const { error } = await auth.updateUser({ password: newPassword });
          if (error) return { error: error.message };
          set({ passwordRecovery: false });
          return { error: null };
        } catch (error) {
          return { error: errorMessage(error) };
        }
      },
    }),
    {
      name: 'tabkeep-app-flow',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ hasOnboarded: state.hasOnboarded }),
    },
  ),
);

let sessionQueue: Promise<void> = Promise.resolve();

function confirmReplaceLocalData(): Promise<boolean> {
  return new Promise((resolve) => {
    useDialogStore.getState().show({
      title: 'Different account',
      message:
        'This phone has TabKeep data from another account. Continuing will permanently delete it. Take a backup first if you need it.',
      confirmText: 'Delete and continue',
      destructive: true,
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

function syncSession(session: AuthSession | null, markReady = false): Promise<void> {
  sessionQueue = sessionQueue.then(async () => {
    if (session) {
      try {
        await claimLocalData(session.user.email?.toLowerCase() ?? session.user.id, confirmReplaceLocalData);
      } catch (error) {
        await auth.signOut({ scope: 'local' }).catch(() => {});
        useAppFlowStore.setState({ session: null, user: null, isSignedIn: false, authReady: true });
        if (error instanceof LocalDataKeptError) return;
        console.error('[auth] preparing local data failed', error);
        useDialogStore.getState().show({
          title: "Couldn't sign in",
          message: 'Something went wrong preparing this account on your device. Please try again.',
          confirmText: 'OK',
          onConfirm: () => {},
        });
        return;
      }
    }
    useAppFlowStore.setState({
      session,
      user: session?.user ?? null,
      isSignedIn: !!session,
      ...(markReady && { authReady: true }),
    });
  });
  return sessionQueue;
}

const restoreTimer = setTimeout(() => {
  if (!useAppFlowStore.getState().authReady) useAppFlowStore.setState({ authReady: true });
}, SESSION_RESTORE_TIMEOUT_MS);

auth
  .getSession()
  .then(({ data: { session } }) => syncSession(session, true))
  .catch((error) => {
    console.warn('[auth] restoring session failed', error);
    useAppFlowStore.setState({ authReady: true });
  })
  .finally(() => clearTimeout(restoreTimer));

auth.onAuthStateChange((_event, session) => {
  syncSession(session);
});

useAppFlowStore.subscribe((state, previous) => {
  if (state.isSignedIn === previous.isSignedIn) return;
  if (state.isSignedIn) startSync();
  else stopSync();
});
