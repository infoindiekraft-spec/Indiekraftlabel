"use server";

import { z } from "zod";
import { getOrderView } from "@/database/orders";
import { verifyOrderContact } from "@/database/support";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";
import { trackingFor, type TrackingData } from "./tracking";

export type TrackState =
  | { status: "idle" }
  | { status: "error"; message: string; fields?: Record<string, string> }
  | { status: "found"; data: TrackingData };

const schema = z.object({
  order: z.string().trim().toUpperCase().regex(/^IK-\d{4}-\d{6}$/, "Enter the order number, like IK-2026-000123."),
  contact: z.string().trim().min(3, "Enter the email or mobile number used for the order.").max(200),
});

// One answer for a wrong number, a wrong contact and a missing order, so numbers can't be probed.
const NOT_FOUND = "We couldn't find an order with those details. Check the order number and the email or mobile number used at checkout.";

/** Tracking for anyone holding the order number and the email or phone it was placed with. */
export async function lookupTracking(_prev: TrackState, form: FormData): Promise<TrackState> {
  if (!isSupabaseConfigured()) return { status: "error", message: "Tracking needs the store database, which this preview does not have." };
  const parsed = schema.safeParse({ order: form.get("order") ?? "", contact: form.get("contact") ?? "" });
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  try {
    if (!(await allow("track", await clientKey(), 10, 3600))) {
      return { status: "error", message: "Too many tries. Please wait an hour, or sign in to see your orders." };
    }
    const orderId = await verifyOrderContact(parsed.data.order, parsed.data.contact);
    if (!orderId) return { status: "error", message: NOT_FOUND };
    const order = await getOrderView(parsed.data.order);
    if (!order || order.id !== orderId) return { status: "error", message: NOT_FOUND };
    if (order.status === "pending_payment" || order.status === "payment_failed") {
      return { status: "error", message: "This order hasn't been paid, so there's nothing to track yet." };
    }
    return { status: "found", data: await trackingFor(order) };
  } catch (e) {
    console.error("[track] lookup failed", e instanceof Error ? e.message : "unknown error");
    return { status: "error", message: "We couldn't look that up just now. Please try again in a minute." };
  }
}
