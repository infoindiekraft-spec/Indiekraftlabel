import { z } from "zod";

/**
 * Public configuration that is safe to ship to the browser.
 * Each variable is referenced literally so Next.js can inline it at build time.
 */
const publicSchema = z.object({
  siteUrl: z.url().default("http://localhost:3000"),
  supabaseUrl: z.url().optional(),
  supabaseAnonKey: z.string().min(1).optional(),
  // Set to "true" once the Google provider is configured in Supabase Auth.
  googleAuthEnabled: z.boolean().default(false),
});

const parsed = publicSchema.safeParse({
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
  googleAuthEnabled: process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true",
});

if (!parsed.success) {
  throw new Error(
    `Invalid public environment variables: ${z.prettifyError(parsed.error)}`,
  );
}

export const publicEnv = parsed.data;

export type SupabasePublicConfig = { url: string; anonKey: string };

/**
 * Supabase is optional until the owner's project is connected. Callers that need it
 * get null and must degrade honestly (for example, show "accounts are not available yet").
 */
export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const { supabaseUrl, supabaseAnonKey } = publicEnv;
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return { url: supabaseUrl, anonKey: supabaseAnonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}
