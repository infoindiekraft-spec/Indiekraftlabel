import { timingSafeEqual } from "node:crypto";
import { drainOutbox } from "@/features/email/outbox";
import { optionalServerEnv } from "@/lib/env.server";

/**
 * Daily backstop for transactional email: sends anything still queued (most emails go out right
 * after the request that queued them). Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  const secret = optionalServerEnv("CRON_SECRET");
  if (!secret) return Response.json({ error: "Not configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const total = { sent: 0, retry: 0, failed: 0, skipped: 0 };
    let provider: string | null = null;
    // Up to 5 batches of 20 per run.
    for (let i = 0; i < 5; i++) {
      const run = await drainOutbox(20);
      provider = run.provider;
      total.sent += run.sent;
      total.retry += run.retry;
      total.failed += run.failed;
      total.skipped += run.skipped;
      if (!provider || run.sent + run.retry + run.failed + run.skipped < 20) break;
    }
    return Response.json({ ...total, ...(provider ? {} : { note: "No email provider connected" }) });
  } catch (e) {
    console.error("[email] cron run failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "Send failed" }, { status: 500 });
  }
}
