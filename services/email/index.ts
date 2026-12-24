import "server-only";
import { siteConfig } from "@/features/content/site-content";
import { optionalServerEnv } from "@/lib/env.server";
import { MockEmailProvider } from "./mock";
import { ResendProvider } from "./resend";
import type { EmailProvider } from "./types";

export type * from "./types";
export { EmailError } from "./types";
export { MOCK_SUBJECT_PREFIX } from "./mock";

/**
 * The email provider for this deployment:
 * - Resend when RESEND_API_KEY and EMAIL_FROM are set;
 * - otherwise the labelled TEST/MOCK provider (local test inbox), only when EMAIL_PROVIDER=mock
 *   and not on a Vercel production deployment;
 * - otherwise none: emails stay queued (and are dropped after two days).
 */
export function getEmailProvider(): EmailProvider | null {
  const apiKey = optionalServerEnv("RESEND_API_KEY");
  const from = optionalServerEnv("EMAIL_FROM");
  if (apiKey && from) return new ResendProvider({ apiKey, from });
  if (optionalServerEnv("EMAIL_PROVIDER") === "mock" && optionalServerEnv("VERCEL_ENV") !== "production") {
    return new MockEmailProvider(optionalServerEnv("MAILPIT_URL") ?? undefined);
  }
  return null;
}

/** Where customers' replies go: the published support address, when there is one. */
export function replyToAddress(): string | undefined {
  return optionalServerEnv("SUPPORT_EMAIL") ?? siteConfig.supportEmail ?? undefined;
}
