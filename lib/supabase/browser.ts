"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env.public";

let client: SupabaseClient | undefined;

/**
 * Browser client using the public anon key; every query is limited by RLS.
 * Returns null when Supabase is not configured yet.
 */
export function getBrowserSupabase(): SupabaseClient | null {
  const config = getSupabasePublicConfig();
  if (!config) return null;
  client ??= createBrowserClient(config.url, config.anonKey);
  return client;
}
