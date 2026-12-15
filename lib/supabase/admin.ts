import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env.public";
import type { Database } from "@/types/database";
import { MissingEnvError, requireServerEnv } from "@/lib/env.server";

let client: SupabaseClient<Database> | undefined;

/**
 * Service-role client. Bypasses RLS: use only in trusted server code (webhooks,
 * order confirmation, admin actions after a role check). Never pass it to the browser.
 */
export function getAdminSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const config = getSupabasePublicConfig();
  if (!config) throw new MissingEnvError("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY");
  client = createClient<Database>(config.url, requireServerEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
