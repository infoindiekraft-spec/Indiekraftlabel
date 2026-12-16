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
  // Shipping (P7.1). Shiprocket is used when its API user, pickup and parcel values are all set.
  // "mock" is a labelled development stand-in, ignored in production.
  SHIPPING_PROVIDER: z.enum(["shiprocket", "mock"]).optional(),
  SHIPROCKET_EMAIL: z.email().optional(),
  SHIPROCKET_PASSWORD: z.string().min(1).optional(),
  SHIPROCKET_PICKUP_LOCATION: z.string().min(1).max(100).optional(),
  SHIPPING_PICKUP_PINCODE: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit PIN code").optional(),
  // Packed weight of one item (grams) and the box size (cm, LxBxH, e.g. 30x25x5).
  SHIPPING_ITEM_WEIGHT_GRAMS: z.coerce.number().int().min(1).max(30_000).optional(),
  // Token Shiprocket sends with tracking webhooks (x-api-key header). P7.3.
  SHIPROCKET_WEBHOOK_TOKEN: z.string().min(16, "use at least 16 characters").max(200).optional(),
  SHIPPING_PARCEL_CM: z.string().regex(/^\d{1,3}(\.\d)?x\d{1,3}(\.\d)?x\d{1,3}(\.\d)?$/, "must look like 30x25x5").optional(),
  // Email (P7.4). Resend is used when its API key and a sender on a verified domain are set.
  // "mock" sends to the local test inbox (Mailpit), ignored in production.
  EMAIL_PROVIDER: z.enum(["resend", "mock"]).optional(),
  RESEND_API_KEY: z.string().regex(/^re_[A-Za-z0-9_]+$/, "must look like re_…").optional(),
  EMAIL_FROM: z
    .string()
    .regex(/^(?:[^<>@\r\n]{1,80} <[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/, 'must look like "Indiekraft <orders@yourdomain.in>"')
    .optional(),
  SUPPORT_EMAIL: z.email().optional(),
  MAILPIT_URL: z.url().optional(),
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
      SHIPPING_PROVIDER: process.env.SHIPPING_PROVIDER || undefined,
      SHIPROCKET_EMAIL: process.env.SHIPROCKET_EMAIL || undefined,
      SHIPROCKET_PASSWORD: process.env.SHIPROCKET_PASSWORD || undefined,
      SHIPROCKET_PICKUP_LOCATION: process.env.SHIPROCKET_PICKUP_LOCATION || undefined,
      SHIPPING_PICKUP_PINCODE: process.env.SHIPPING_PICKUP_PINCODE || undefined,
      SHIPPING_ITEM_WEIGHT_GRAMS: process.env.SHIPPING_ITEM_WEIGHT_GRAMS || undefined,
      SHIPPING_PARCEL_CM: process.env.SHIPPING_PARCEL_CM || undefined,
      SHIPROCKET_WEBHOOK_TOKEN: process.env.SHIPROCKET_WEBHOOK_TOKEN || undefined,
      EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || undefined,
      RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
      EMAIL_FROM: process.env.EMAIL_FROM || undefined,
      SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || undefined,
      MAILPIT_URL: process.env.MAILPIT_URL || undefined,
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
