import "server-only";
import { allow } from "@/lib/rate-limit";
import { optionalServerEnv } from "@/lib/env.server";

export const AI_LIMITS = {
  /** Longest customer message, in characters. */
  messageChars: 1000,
  /** Earlier messages sent back to the model with each new one. */
  historyTurns: 20,
  /** Tool rounds per answer before the assistant must reply. */
  maxSteps: 6,
  perMinute: 8,
  perDay: 150,
  storePerDay: 2000,
} as const;

export type MessageCheck = { ok: true; text: string } | { ok: false; reason: "empty" | "too_long" };

/** Trims the message, drops control characters, and enforces the length limit. */
export function checkMessage(raw: unknown): MessageCheck {
  if (typeof raw !== "string") return { ok: false, reason: "empty" };
  const text = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!text) return { ok: false, reason: "empty" };
  if (text.length > AI_LIMITS.messageChars) return { ok: false, reason: "too_long" };
  return { ok: true, text };
}

export type LimitResult = "ok" | "slow_down" | "daily_limit" | "store_limit";

/**
 * Per person (signed-in user id or hashed client key) and store-wide limits. Each call
 * counts one message. Like every limit here it fails open if the database is unreachable,
 * but then the assistant cannot read data either and shows its fallback.
 */
export async function allowAiMessage(kind: "stylist" | "support", who: string): Promise<LimitResult> {
  if (!(await allow(`ai:${kind}:min`, who, AI_LIMITS.perMinute, 60))) return "slow_down";
  if (!(await allow(`ai:${kind}:day`, who, AI_LIMITS.perDay, 86_400))) return "daily_limit";
  const storeMax = optionalServerEnv("AI_DAILY_LIMIT") ?? AI_LIMITS.storePerDay;
  if (!(await allow("ai:store:day", "all", storeMax, 86_400))) return "store_limit";
  return "ok";
}
