import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env.public";
import type { Database } from "@/types/database";

let client: SupabaseClient<Database> | undefined;

/**
 * Cookie-free anon client for public catalogue reads. No session, so results are the
 * same for every visitor and can be cached ("use cache"). RLS limits it to published data.
 */
export function getPublicSupabase(): SupabaseClient<Database> | null {
  const config = getSupabasePublicConfig();
  if (!config) return null;
  client ??= createClient<Database>(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
