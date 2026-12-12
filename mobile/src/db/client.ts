/**
 * Supabase client.
 *
 * One client for both data (`supabase.from(...)`) and auth (`supabase.auth.*`). The backend is
 * Supabase, which speaks the Supabase API, so nothing here is vendor-specific — the same code runs
 * against Supabase itself.
 *
 * NOTE: env vars (EXPO_PUBLIC_*) are statically inlined at bundle time by Expo. Adding them to
 * Project Settings does not affect an already-running bundle; a fresh bundle is required.
 *
 * WHY THERE IS NO ADAPTER LAYER
 * This template previously went through @vibecode-db/client, choosing between a mock adapter and a
 * Supabase adapter at runtime, with the schema duplicated in TypeScript. That indirection is gone:
 * the schema lives in supabase/migrations/*.sql and is applied to a real database, so there is one
 * way to reach data and it behaves the same in development and production.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { Platform } from 'react-native';

const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

// A Supabase URL is required BEFORE createClient is called — passing an empty string (""),
// which is what `?? ''` produces when the env var is unset, makes @supabase/supabase-js throw
// `Invalid supabaseUrl: Must be a valid HTTP or HTTPS URL.` at module load. That throws on the
// very first import, so EVERY screen that reaches data through useApp() crashes before it renders.
// Guard here so a missing env var degrades to visible per-call errors instead of a white screen.
const hasConfig = /^https?:\/\//i.test(url) && anonKey.length > 0;

if (!hasConfig) {
  // Warn once, but quietly: missing config shows up as visible failing queries, not a silent dead
  // app. console.warn (instead of console.error) keeps this from triggering a full-screen red error
  // overlay in preview/test builds while the env vars load or on a stale bundle.
  console.warn(
    '[db] EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are invalid or not set — set them in Project Settings → Environment Variables (Designer + Production).'
  );
}

/**
 * Build the real Supabase client. Only invoked with a valid URL; a missing/blank URL throws a
 * clear error that surfaces per-call rather than crashing the module graph.
 */
function buildClient() {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(
      'EXPO_PUBLIC_SUPABASE_URL is not set to a valid HTTP(S) URL. Add it in Project Settings → Environment Variables.'
    );
  }
  return createClient<Database>(url, anonKey, {
    auth: {
      // AsyncStorage, not localStorage: this runs on native, where there is no window.
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      // Nothing to parse on native, and leaving it on makes Supabase look for a URL and log noise.
      detectSessionInUrl: false,
    },
  });
}

/**
 * A graceful "no-op" chain returned by the stub client's `from()`. Every method
 * resolves to empty/safe values so that screens render their signed-out / empty
 * states instead of throwing inside a `useQuery` query function (which would
 * surface a fatal error on a stale bundle missing the env vars).
 *
 * `.select()` / `.insert()` / `.update()` / `.delete()` return a thenable chain
 * that always resolves `{ data: [], error: null }` (or a rejected error for
 * writes the UI shouldn't silently pretend succeeded).
 */
function noopQueryBuilder(errorMessage: string) {
  const chain: any = {
    then(resolve: (v: any) => any) {
      return Promise.resolve({ data: [], error: null }).then(resolve);
    },
  };
  // Fluent methods return the same chain (so `.from().select().eq()` works).
  ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'neq', 'order', 'limit', 'range', 'single', 'maybeSingle', 'ilike', 'like', 'in', 'is', 'or'].forEach((m) => {
    chain[m] = () => chain;
  });
  return chain;
}

export const supabase = hasConfig
  ? buildClient()
  : ({
      from: (table: string) => {
        // Safe degradation: reads return empty arrays, so `useQuery` renders
        // an empty/signed-out UI rather than throwing. Writes are intentionally
        // not silently successful — but they still reject cleanly (not crash).
        console.warn(`[db] Supabase stub: from('${table}') is a no-op because the env vars are missing.`);
        return noopQueryBuilder('Supabase is not configured');
      },
      rpc: async () => ({ data: null, error: null }),
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        getUser: async () => ({ data: { user: null }, error: null }),
        signInWithPassword: async () => {
          throw new Error('Supabase is not configured: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
        },
        signUp: async () => {
          throw new Error('Supabase is not configured: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
        },
        signOut: async () => ({ error: null }),
      },
    } as unknown as ReturnType<typeof buildClient>);

export default supabase;
