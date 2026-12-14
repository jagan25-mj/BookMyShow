import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { api, ApiError, setSession } from './api';
import { readJson, remove, writeJson } from './storage';
import type { User } from './types';

/**
 * The signed-in account. The session token lives in the phone's secure keychain (Keychain on
 * iOS, Keystore on Android); the profile is cached so the app opens signed in while offline.
 */
const TOKEN_KEY = 'grandstand.session';
const USER_KEY = 'auth:user:v1';

const secure = {
  get: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

interface AuthState {
  ready: boolean;
  user: User | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const clear = useCallback(async () => {
    setSession(null);
    setUser(null);
    await Promise.all([secure.del(TOKEN_KEY).catch(() => {}), remove(USER_KEY)]);
  }, []);

  const save = useCallback(async (token: string, u: User) => {
    await secure.set(TOKEN_KEY, token);
    await writeJson(USER_KEY, u);
    setSession(token, () => void clear());
    setUser(u);
  }, [clear]);

  const refresh = useCallback(async () => {
    try {
      const { user: u } = await api.me();
      setUser(u);
      await writeJson(USER_KEY, u);
    } catch (e) {
      // Offline or the server is busy: stay signed in with the saved profile.
      if (e instanceof ApiError && e.status === 401) await clear();
    }
  }, [clear]);

  useEffect(() => {
    (async () => {
      const [token, saved] = await Promise.all([secure.get(TOKEN_KEY).catch(() => null), readJson<User>(USER_KEY)]);
      if (token) {
        setSession(token, () => void clear());
        setUser(saved);
        setReady(true);
        void refresh();
      } else {
        setReady(true);
      }
    })();
  }, [clear, refresh]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user,
      refresh,
      async signIn(email, password) {
        const r = await api.signIn(email.trim(), password);
        await save(r.token, r.user);
      },
      async signUp(name, email, password) {
        const r = await api.signUp(name.trim(), email.trim(), password);
        await save(r.token, r.user);
      },
      async signOut() {
        await api.signOut().catch(() => {});
        await clear();
      },
    }),
    [ready, user, refresh, save, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
