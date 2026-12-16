import { timingSafeEqual } from "node:crypto";
import { applyTracking, findCourierShipmentByAwb } from "@/database/shipping";
import { parseShiprocketWebhook } from "@/features/shipping/shiprocket-webhook";
import { optionalServerEnv } from "@/lib/env.server";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/**
 * Shiprocket tracking webhook. Shiprocket sends the token set in its webhook settings in the
 * `x-api-key` header; it must equal SHIPROCKET_WEBHOOK_TOKEN. (The path avoids the word
 * "shiprocket": Shiprocket refuses webhook URLs that contain it.) Updates for unknown AWBs are
 * acknowledged and ignored; a database failure answers 500 so Shiprocket sends it again, which
 * is safe because applying the same update twice changes nothing.
 */
export async function POST(request: Request) {
  const token = optionalServerEnv("SHIPROCKET_WEBHOOK_TOKEN");
  if (!token) return Response.json({ error: "Webhook not configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("x-api-key") ?? "");
  const expected = Buffer.from(token);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = await request.text();
  if (raw.length > 256 * 1024) return Response.json({ error: "Too large" }, { status: 413 });
  let body: unknown = null;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    return Response.json({ ok: true, ignored: "unreadable" });
  }
  const update = parseShiprocketWebhook(body);
  if (!update) return Response.json({ ok: true, ignored: "no awb" });

  try {
    const shipment = await findCourierShipmentByAwb(update.awb);
    if (!shipment) return Response.json({ ok: true, ignored: "unknown awb" });
    const status = await applyTracking(shipment.id, update.tracking);
    sendQueuedEmailsSoon();
    return Response.json({ ok: true, status });
  } catch (e) {
    console.error("[shipping] webhook failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "Could not apply" }, { status: 500 });
  }
}
