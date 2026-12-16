"use server";

import { z } from "zod";
import {
  confirmPayment,
  findReusablePayment,
  getOrderByNumberForPayment,
  getPaymentByProviderOrderId,
  insertPayment,
  recordPaymentFailure,
  releaseReservation,
  reopenForPayment,
  type PayableOrder,
} from "@/database/payments";
import { currentCart } from "@/features/cart/session";
import { canAccessOrder } from "@/features/orders/access";
import { reconcileProviderOrder } from "@/features/payments/settle";
import { allow, clientKey } from "@/lib/rate-limit";
import { getPaymentProvider, MockPaymentProvider, type PaymentStart } from "@/services/payments";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/*
 * Payment steps after an order is placed. Every action re-reads the order and checks the
 * caller may act on it; amounts always come from the order, never from the browser.
 */

const orderNumber = z.string().regex(/^IK-\d{4}-\d{6}$/);
const providerId = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

export type StartPaymentResult =
  | {
      ok: true;
      start: PaymentStart;
      orderNumber: string;
      prefill: { name: string | null; email: string; contact: string };
    }
  | { ok: false; message: string; state?: "paid" | "expired" | "unavailable" };

export type VerifyPaymentResult =
  | { ok: true; orderNumber: string }
  | { ok: false; message: string; state?: "late" | "unverified" };

async function authorisedOrder(number: string): Promise<PayableOrder | null> {
  const order = await getOrderByNumberForPayment(number);
  if (!order || !(await canAccessOrder(order))) return null;
  return order;
}

const NOT_FOUND = "We couldn't find that order.";

export async function startPayment(input: unknown): Promise<StartPaymentResult> {
  const parsed = orderNumber.safeParse((input as { orderNumber?: unknown } | null)?.orderNumber);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };
  try {
    const provider = getPaymentProvider();
    if (!provider) {
      return {
        ok: false,
        state: "unavailable",
        message: "Online payment is not set up yet, so this order cannot be paid. It will be released automatically.",
      };
    }
    if (!(await allow("payment", await clientKey(), 30, 600))) {
      return { ok: false, message: "Too many attempts. Please wait a few minutes and try again." };
    }
    const order = await authorisedOrder(parsed.data);
    if (!order) return { ok: false, message: NOT_FOUND };
    if (order.status !== "pending_payment" && order.status !== "payment_failed") {
      return order.status === "cancelled"
        ? { ok: false, state: "expired", message: "This order was cancelled because it wasn't paid in time. Your cart is still saved." }
        : { ok: false, state: "paid", message: "This order has already been paid." };
    }
    if (order.reservationExpiresAt && new Date(order.reservationExpiresAt).getTime() <= Date.now()) {
      await releaseReservation(order.id, "Payment not completed in time");
      return { ok: false, state: "expired", message: "The time to pay for this order ran out, so it was cancelled. Your cart is still saved." };
    }
    if (order.status === "payment_failed") await reopenForPayment(order.id);

    let providerOrderId = (await findReusablePayment(order.id, provider.name, order.total))?.provider_order_id;
    // Money may have been taken while the browser lost track (closed tab, dropped network):
    // ask the provider before offering to pay again.
    if (providerOrderId && (await reconcileProviderOrder(providerOrderId)) === "paid") {
      return { ok: false, state: "paid", message: "This order has already been paid." };
    }
    if (!providerOrderId) {
      ({ providerOrderId } = await provider.createOrder({
        amount: order.total,
        receipt: order.orderNumber,
        notes: { order_number: order.orderNumber },
      }));
      await insertPayment(order.id, provider.name, providerOrderId, order.total);
    }
    return {
      ok: true,
      orderNumber: order.orderNumber,
      start: { provider: provider.name, keyId: provider.keyId, providerOrderId, amount: order.total, currency: "INR" },
      prefill: { name: order.recipientName, email: order.email, contact: order.phone },
    };
  } catch (e) {
    console.error("[payment] start failed", e);
    return { ok: false, message: "We couldn't start the payment. Nothing has been charged. Please try again." };
  }
}

const verifySchema = z.object({
  orderNumber,
  providerOrderId: providerId,
  paymentId: providerId,
  signature: z.string().regex(/^[0-9a-f]{64}$/i),
});

/**
 * Called with what Checkout returns after a successful payment. The signature
 * (HMAC-SHA256 of `order_id|payment_id` with the key secret) proves Razorpay issued it;
 * the webhook (P4.7) confirms the same payment independently.
 */
export async function verifyPayment(input: unknown): Promise<VerifyPaymentResult> {
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return { ok: false, state: "unverified", message: "We couldn't verify this payment." };
  const { providerOrderId, paymentId, signature } = parsed.data;
  try {
    const provider = getPaymentProvider();
    const order = await authorisedOrder(parsed.data.orderNumber);
    const payment = await getPaymentByProviderOrderId(providerOrderId);
    if (!provider || !order || !payment || payment.order_id !== order.id || payment.provider !== provider.name) {
      return { ok: false, state: "unverified", message: "We couldn't verify this payment." };
    }
    if (!provider.verifyCheckoutSignature({ providerOrderId, paymentId, signature })) {
      console.warn("[payment] signature mismatch", { orderNumber: order.orderNumber, providerOrderId });
      return {
        ok: false,
        state: "unverified",
        message: "We couldn't verify this payment. If money was taken, it will be confirmed or refunded automatically.",
      };
    }
    const outcome = await confirmPayment({ providerOrderId, paymentId, amount: payment.amount_paise });
    sendQueuedEmailsSoon();
    if (outcome === "late_payment") {
      return {
        ok: false,
        state: "late",
        message: "Your payment arrived after this order's time to pay ran out, so the order was cancelled. The payment will be refunded in full.",
      };
    }
    try {
      await (await currentCart()).clear();
    } catch (e) {
      console.error("[payment] cart clear failed", e);
    }
    return { ok: true, orderNumber: order.orderNumber };
  } catch (e) {
    console.error("[payment] verify failed", e);
    return {
      ok: false,
      message: "We couldn't confirm your payment just now. If money was taken, your order will be confirmed automatically.",
    };
  }
}

const failureSchema = z.object({
  orderNumber,
  providerOrderId: providerId,
  paymentId: providerId.nullable().default(null),
  code: z.string().max(100).default("PAYMENT_FAILED"),
  description: z.string().max(500).default("Payment failed"),
});

/** Records a failure Checkout reported, so the order shows it. The webhook is authoritative. */
export async function reportPaymentFailure(input: unknown): Promise<void> {
  const parsed = failureSchema.safeParse(input);
  if (!parsed.success) return;
  try {
    const order = await authorisedOrder(parsed.data.orderNumber);
    const payment = await getPaymentByProviderOrderId(parsed.data.providerOrderId);
    if (!order || !payment || payment.order_id !== order.id) return;
    await recordPaymentFailure(parsed.data);
  } catch (e) {
    console.error("[payment] failure report failed", e);
  }
}

/**
 * TEST/MOCK gateway: only when the mock provider is active (no Razorpay keys, PAYMENTS_MOCK
 * set, not production). Returns what Razorpay Checkout would return.
 */
export async function mockGateway(
  input: unknown,
): Promise<{ ok: true; paymentId: string; signature: string } | { ok: false; code: string; description: string }> {
  const parsed = z.object({ orderNumber, providerOrderId: providerId, outcome: z.enum(["success", "failure"]) }).safeParse(input);
  const provider = getPaymentProvider();
  if (!parsed.success || !(provider instanceof MockPaymentProvider)) {
    return { ok: false, code: "UNAVAILABLE", description: "Mock payments are not enabled." };
  }
  const order = await authorisedOrder(parsed.data.orderNumber);
  const payment = await getPaymentByProviderOrderId(parsed.data.providerOrderId);
  if (!order || !payment || payment.order_id !== order.id) {
    return { ok: false, code: "UNAVAILABLE", description: "Unknown order." };
  }
  if (parsed.data.outcome === "failure") {
    return { ok: false, code: "BAD_REQUEST_ERROR", description: "Test payment declined (mock)." };
  }
  return { ok: true, ...provider.pay(parsed.data.providerOrderId) };
}
