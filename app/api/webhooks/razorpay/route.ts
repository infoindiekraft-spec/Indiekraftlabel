import { createHash } from "node:crypto";
import { beginPaymentEvent, finishPaymentEvent, isPermanentPaymentError } from "@/database/payments";
import { handleRazorpayEvent, minimalPayload, providerOrderIdOf, type RazorpayEvent } from "@/features/payments/razorpay-webhook";
import { optionalServerEnv } from "@/lib/env.server";
import { verifyWebhookSignature } from "@/services/payments/razorpay";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/**
 * Razorpay webhook. The signature is checked over the raw body with the webhook secret
 * before anything is parsed. Each event is processed once (x-razorpay-event-id); a failure
 * answers 500 so Razorpay delivers it again, and the retry picks up where it left off.
 */
export async function POST(request: Request) {
  const secret = optionalServerEnv("RAZORPAY_WEBHOOK_SECRET");
  if (!secret) return Response.json({ error: "Webhook not configured" }, { status: 503 });

  const raw = await request.text();
  if (raw.length > 512 * 1024) return Response.json({ error: "Too large" }, { status: 413 });
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature, secret)) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: RazorpayEvent;
  try {
    event = JSON.parse(raw) as RazorpayEvent;
    if (typeof event.event !== "string") throw new Error("no event");
  } catch {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }

  const eventId = request.headers.get("x-razorpay-event-id") || `body_${createHash("sha256").update(raw).digest("hex")}`;
  const providerOrderId = providerOrderIdOf(event);
  try {
    if ((await beginPaymentEvent("razorpay", eventId, event.event, minimalPayload(event))) === "duplicate") {
      return Response.json({ status: "duplicate" });
    }
  } catch (e) {
    console.error("[webhook] could not record event", e);
    return Response.json({ error: "Try again" }, { status: 500 });
  }

  try {
    const result = await handleRazorpayEvent(event);
    sendQueuedEmailsSoon();
    await finishPaymentEvent(eventId, providerOrderId, null, true);
    return Response.json({ status: "ok", result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const permanent = isPermanentPaymentError(e);
    console.error("[webhook] processing failed", { eventId, event: event.event, permanent, message });
    await finishPaymentEvent(eventId, providerOrderId, message, permanent).catch(() => undefined);
    // Permanent problems are acknowledged (redelivery cannot fix them) and kept for staff.
    return permanent ? Response.json({ status: "error recorded" }) : Response.json({ error: "Try again" }, { status: 500 });
  }
}
