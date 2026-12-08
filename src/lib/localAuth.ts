import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthSession } from '@supabase/supabase-js';

type Listener = (event: string, session: AuthSession | null) => void;
type Result<T = object> = Promise<{ data: T; error: { message: string } | null }>;

const USERS_KEY = 'tabkeep-local-users';
const SESSION_KEY = 'tabkeep-local-session';
const listeners = new Set<Listener>();

const readJson = async <T>(key: string, fallback: T): Promise<T> => {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const readUsers = () => readJson<Record<string, string>>(USERS_KEY, {});

const readSession = () => readJson<AuthSession | null>(SESSION_KEY, null);

const makeSession = (email: string, fullName?: string): AuthSession =>
  ({
    access_token: `local-${email}`,
    refresh_token: `local-${email}`,
    token_type: 'bearer',
    expires_in: 0,
    user: { id: email, email, aud: 'local', app_metadata: {}, user_metadata: fullName ? { full_name: fullName } : {}, created_at: new Date().toISOString() },
  }) as AuthSession;

const setSession = async (event: string, session: AuthSession | null) => {
  if (session) await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else await AsyncStorage.removeItem(SESSION_KEY);
  listeners.forEach((fn) => fn(event, session));
};

const fail = (message: string) => ({ data: { session: null }, error: { message } });

// Device-only auth used when Supabase keys are not configured.
export const localAuth = {
  getSession: async (): Result<{ session: AuthSession | null }> => ({ data: { session: await readSession() }, error: null }),
  onAuthStateChange: (fn: Listener) => {
    listeners.add(fn);
    return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } };
  },
  signUp: async ({
    email,
    password,
    options,
  }: {
    email: string;
    password: string;
    options?: { data?: { full_name?: string } };
  }): Result<{ session: AuthSession | null }> => {
    const key = email.trim().toLowerCase();
    const users = await readUsers();
    if (users[key]) return fail('An account with this email already exists.');
    await AsyncStorage.setItem(USERS_KEY, JSON.stringify({ ...users, [key]: password }));
    const session = makeSession(key, options?.data?.full_name);
    await setSession('SIGNED_IN', session);
    return { data: { session }, error: null };
  },
  signInWithPassword: async ({ email, password }: { email: string; password: string }): Result<{ session: AuthSession | null }> => {
    const key = email.trim().toLowerCase();
    const users = await readUsers();
    if (users[key] !== password) return fail('Invalid email or password.');
    const session = makeSession(key);
    await setSession('SIGNED_IN', session);
    return { data: { session }, error: null };
  },
  signOut: async (_opts?: { scope?: 'global' | 'local' | 'others' }) => {
    await setSession('SIGNED_OUT', null);
    return { error: null };
  },
  resetPasswordForEmail: async (_email: string, _opts?: object) => ({
    data: {},
    error: { message: 'Password reset is unavailable in offline mode.' },
  }),
  setSession: async (_tokens: { access_token: string; refresh_token: string }) => ({
    data: {},
    error: { message: 'Password reset is unavailable in offline mode.' },
  }),
  updateUser: async ({ password }: { password: string }) => {
    const session = await readSession();
    const email = session?.user.email;
    if (!email) return { data: {}, error: { message: 'Not signed in.' } };
    const users = await readUsers();
    await AsyncStorage.setItem(USERS_KEY, JSON.stringify({ ...users, [email]: password }));
    return { data: {}, error: null };
  },
};
