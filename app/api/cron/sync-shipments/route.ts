import { timingSafeEqual } from "node:crypto";
import { shipmentsToSync } from "@/database/shipping";
import { syncShipment } from "@/features/shipping/fulfil";
import { optionalServerEnv } from "@/lib/env.server";
import { getShipping } from "@/services/shipping";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/**
 * Scheduled tracking sync, in case webhooks are missed. Vercel Cron sends
 * `Authorization: Bearer $CRON_SECRET`. Reads up to 40 live shipments, least recently updated
 * first, one at a time to stay inside the provider's rate limit.
 */
export async function GET(request: Request) {
  const secret = optionalServerEnv("CRON_SECRET");
  if (!secret) return Response.json({ error: "Not configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const setup = getShipping();
  if (!setup) return Response.json({ synced: 0, skipped: 0, failed: 0, note: "No shipping provider connected" });

  let synced = 0;
  let skipped = 0;
  let failed = 0;
  try {
    for (const shipment of await shipmentsToSync(40)) {
      if (shipment.provider !== setup.provider.name) {
        skipped++;
        continue;
      }
      try {
        await syncShipment(shipment, setup);
        synced++;
      } catch (e) {
        failed++;
        console.error("[shipping] sync failed", shipment.id, e instanceof Error ? e.message : "unknown error");
        if (e instanceof Error && e.name === "ShippingError" && (e as { reason?: string }).reason === "rate_limited") break;
      }
    }
    sendQueuedEmailsSoon();
    return Response.json({ synced, skipped, failed });
  } catch (e) {
    console.error("[shipping] sync run failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "Sync failed" }, { status: 500 });
  }
}
