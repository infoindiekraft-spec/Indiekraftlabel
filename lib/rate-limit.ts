import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** Client IP from the proxy headers (Vercel sets x-forwarded-for), hashed before storage. */
export async function clientKey(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

/**
 * Fixed-window limit backed by Postgres (`rate_limit_hit`). Returns true when allowed.
 * Fails open with a logged error if the database is unreachable, so a database outage
 * does not block every visitor; callers that must fail closed should check themselves.
 */
export async function allow(bucket: string, key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await getAdminSupabase().rpc("rate_limit_hit", {
    p_key: `${bucket}:${key}`,
    p_window_seconds: windowSeconds,
    p_max: max,
  });
  if (error) {
    console.error("[rate-limit]", bucket, error.code, error.message);
    return true;
  }
  return data;
}
