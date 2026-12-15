import "server-only";
import { headers } from "next/headers";
import { publicEnv } from "@/lib/env.public";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/**
 * Origin for links in auth emails and OAuth redirects. Uses the configured site URL,
 * except for local hosts (dev and e2e on other ports). Supabase also checks every
 * redirect against its allow-list, so an unexpected host is never used.
 */
export async function authOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  if (LOCAL_HOST.test(host)) return `http://${host}`;
  return publicEnv.siteUrl.replace(/\/$/, "");
}
