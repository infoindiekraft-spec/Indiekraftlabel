import { timingSafeEqual } from "node:crypto";
import { reconcilePayments } from "@/features/payments/reconcile";
import { optionalServerEnv } from "@/lib/env.server";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/** Scheduled payment reconciliation. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = optionalServerEnv("CRON_SECRET");
  if (!secret) return Response.json({ error: "Not configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await reconcilePayments();
    sendQueuedEmailsSoon();
    return Response.json(result);
  } catch (e) {
    console.error("[reconcile] run failed", e);
    return Response.json({ error: "Reconciliation failed" }, { status: 500 });
  }
}
