import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Importing this module from a Client Component fails the build.
 * Values are validated lazily so pages that do not need a secret still render
 * when it is missing (for example, before the owner adds production keys).
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  // Razorpay (P4.6–P4.7). The key id is public (sent to the browser for Checkout);
  // the key secret and webhook secret never leave the server.
  RAZORPAY_KEY_ID: z.string().regex(/^rzp_(test|live)_[A-Za-z0-9]+$/, "must look like rzp_test_… or rzp_live_…").optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  // Development/testing only: a labelled mock payment provider when Razorpay keys are absent.
  PAYMENTS_MOCK: z.enum(["true", "false"]).optional(),
  // Shared secret Vercel Cron sends as a Bearer token to scheduled routes (P4.7).
  CRON_SECRET: z.string().min(16).optional(),
  VERCEL_ENV: z.string().optional(),
  // AI assistants (P6.1). "mock" is a labelled development stand-in, ignored in production.
  AI_PROVIDER: z.enum(["anthropic", "mock"]).optional(),
  AI_MODEL: z.string().regex(/^[A-Za-z0-9._:@-]{1,100}$/, "must be a model id").optional(),
  AI_API_KEY: z.string().min(1).optional(),
  AI_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).optional(),
  // Most AI messages the whole store may send per day (cost guard). Default 2000.
  AI_DAILY_LIMIT: z.coerce.number().int().min(0).max(1_000_000).optional(),
});

let cached: z.infer<typeof serverSchema> | undefined;

function serverEnv() {
  if (!cached) {
    const parsed = serverSchema.safeParse({
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
      RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || undefined,
      RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || undefined,
      RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || undefined,
      PAYMENTS_MOCK: process.env.PAYMENTS_MOCK || undefined,
      CRON_SECRET: process.env.CRON_SECRET || undefined,
      VERCEL_ENV: process.env.VERCEL_ENV || undefined,
      AI_PROVIDER: process.env.AI_PROVIDER || undefined,
      AI_MODEL: process.env.AI_MODEL || undefined,
      AI_API_KEY: process.env.AI_API_KEY || undefined,
      AI_EFFORT: process.env.AI_EFFORT || undefined,
      AI_DAILY_LIMIT: process.env.AI_DAILY_LIMIT || undefined,
    });
    if (!parsed.success) {
      throw new Error(
        `Invalid server environment variables: ${z.prettifyError(parsed.error)}`,
      );
    }
    cached = parsed.data;
  }
  return cached;
}

export class MissingEnvError extends Error {
  constructor(name: string) {
    super(`${name} is not set. Add it to .env.local (development) or the Vercel project settings.`);
    this.name = "MissingEnvError";
  }
}

export function requireServerEnv<K extends keyof z.infer<typeof serverSchema>>(
  name: K,
): NonNullable<z.infer<typeof serverSchema>[K]> {
  const value = serverEnv()[name];
  if (value === undefined) throw new MissingEnvError(name);
  return value as NonNullable<z.infer<typeof serverSchema>[K]>;
}

/** Optional server values (no error when missing). */
export function optionalServerEnv<K extends keyof z.infer<typeof serverSchema>>(name: K): z.infer<typeof serverSchema>[K] {
  return serverEnv()[name];
}
