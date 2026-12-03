import {
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface AuthError {
  message: string;
  code?: string;
}

// The slice of supabase.auth the app uses, so tests can stub it.
export interface AuthClient {
  signInWithOtp(args: {
    email: string;
    options: { shouldCreateUser: false };
  }): Promise<{ error: AuthError | null }>;
  verifyOtp(args: { email: string; token: string; type: 'email' }): Promise<{ error: AuthError | null }>;
  getSession(): Promise<{ signedIn: boolean; userId?: string | null; email?: string | null }>;
  /** Asks the server whether the signed-in account still exists. 'unknown' when it can't tell. */
  checkUser(): Promise<'ok' | 'gone' | 'unknown'>;
  onAuthStateChange(cb: (signedIn: boolean) => void): () => void; // returns unsubscribe
  signOut(opts?: { local?: boolean }): Promise<{ error: AuthError | null }>;
}

type StoredUser = { id: string; email?: string | null };

/**
 * The session supabase-js keeps in its storage. A refresh that fails offline leaves it there but
 * getSession reports none, so this reads it directly (`storage`/`storageKey` are protected fields).
 */
async function readStoredUser(db: SupabaseClient): Promise<StoredUser | null> {
  try {
    const { storage, storageKey } = db.auth as unknown as {
      storage: { getItem(k: string): string | null | Promise<string | null> };
      storageKey: string;
    };
    const raw = await storage.getItem(storageKey);
    const user = raw ? (JSON.parse(raw) as { user?: StoredUser }).user : undefined;
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export function createSupabaseAuthClient(db: SupabaseClient): AuthClient {
  return {
    signInWithOtp: (args) => db.auth.signInWithOtp(args),
    verifyOtp: (args) => db.auth.verifyOtp(args),
    async getSession() {
      const { data, error } = await db.auth.getSession();
      // Opened offline after the token expired: the refresh can't reach the server, so keep the
      // stored session (the app works offline; the next online refresh settles it).
      const user =
        data.session?.user ??
        (error && (isAuthRetryableFetchError(error) || offline()) ? await readStoredUser(db) : null);
      return { signedIn: !!user, userId: user?.id ?? null, email: user?.email ?? null };
    },
    async checkUser() {
      // getSession only reads the token saved in this browser, which stays valid for up to an hour
      // after the account is deleted (APP-45). getUser asks the server.
      if (offline()) return 'unknown';
      const { data, error } = await db.auth.getUser();
      if (data.user) return 'ok';
      if (isAuthSessionMissingError(error)) return 'gone';
      if (isAuthApiError(error) && (error.code === 'user_not_found' || error.code === 'session_not_found')) {
        return 'gone';
      }
      return 'unknown'; // network trouble or an unexpected error: don't sign anyone out over it
    },
    onAuthStateChange(cb) {
      // A null INITIAL_SESSION is what an offline failed refresh looks like; getSession decides that.
      const { data } = db.auth.onAuthStateChange((event, session) => {
        if (session) cb(true);
        else if (event === 'SIGNED_OUT') cb(false);
      });
      return () => data.subscription.unsubscribe();
    },
    // Global sign-out revokes the refresh token on the server. Offline it can't, so clear this
    // device's session instead ('local'), which still signs out here. `local` also suits a
    // deleted account, whose sessions the server already dropped.
    async signOut(opts) {
      if (opts?.local || offline()) return db.auth.signOut({ scope: 'local' });
      const res = await db.auth.signOut();
      return isAuthRetryableFetchError(res.error) ? db.auth.signOut({ scope: 'local' }) : res;
    },
  };
}

// null in demo mode (no Supabase env vars): the app treats the user as signed in.
export const defaultAuthClient: AuthClient | null = supabase ? createSupabaseAuthClient(supabase) : null;
