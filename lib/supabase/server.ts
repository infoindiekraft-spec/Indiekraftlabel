import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env.public";
import type { Database } from "@/types/database";

/**
 * Per-request server client acting as the signed-in user (anon key + session cookie),
 * so RLS applies. Reads cookies, so callers must sit behind a Suspense boundary
 * or run in a server action / route handler.
 */
export async function getServerSupabase(): Promise<SupabaseClient<Database> | null> {
  const config = getSupabasePublicConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  // The auth client reads the clock (token expiry). Mark this as request-time IO so
  // Cache Components never tries to prerender past this point.
  await io();

  return createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies. The proxy refreshes the session
          // on every navigation, so a write skipped here is not lost.
        }
      },
    },
  });
}
