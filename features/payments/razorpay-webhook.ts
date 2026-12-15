import "server-only";
import * as repo from "@/database/payments";
import { getPaymentProvider } from "@/services/payments";
import type { RazorpayPaymentEntity } from "@/services/payments/razorpay";
import { settleCaptured } from "./settle";

/*
 * Razorpay webhook events (signature already verified by the route). Handled:
 *   payment.captured, order.paid  -> confirm the order (or refund a late payment)
 *   payment.authorized            -> capture it (in case automatic capture is off)
 *   payment.failed                -> record the failure (the reservation stays for a retry)
 *   refund.processed              -> mark the refund complete
 * Anything else is acknowledged and ignored.
 */

export type RazorpayEvent = {
  event: string;
  created_at?: number;
  payload?: {
    payment?: { entity: RazorpayPaymentEntity };
    order?: { entity: { id: string; status?: string } };
    refund?: { entity: { id: string; payment_id: string; amount: number; status: string } };
  };
};

export function providerOrderIdOf(e: RazorpayEvent): string | null {
  return e.payload?.payment?.entity.order_id ?? e.payload?.order?.entity.id ?? null;
}

/** What we keep of an event: ids, amounts, statuses. No card, VPA, email or phone. */
export function minimalPayload(e: RazorpayEvent) {
  const p = e.payload?.payment?.entity;
  const r = e.payload?.refund?.entity;
  return {
    event: e.event,
    created_at: e.created_at ?? null,
    payment: p
      ? { id: p.id, order_id: p.order_id, amount: p.amount, currency: p.currency, status: p.status, method: p.method ?? null, error_code: p.error_code ?? null, error_description: p.error_description ?? null }
      : null,
    refund: r ? { id: r.id, payment_id: r.payment_id, amount: r.amount, status: r.status } : null,
  };
}

export async function handleRazorpayEvent(e: RazorpayEvent): Promise<string> {
  const payment = e.payload?.payment?.entity;
  switch (e.event) {
    case "payment.captured":
    case "order.paid": {
      if (!payment?.order_id) return "ignored: no order";
      return settleCaptured({ providerOrderId: payment.order_id, paymentId: payment.id, amount: payment.amount, method: payment.method ?? null });
    }
    case "payment.authorized": {
      if (!payment?.order_id) return "ignored: no order";
      const known = await repo.getPaymentByProviderOrderId(payment.order_id);
      const provider = getPaymentProvider();
      if (!known || !provider || provider.name !== known.provider) return "ignored: unknown order";
      await provider.capturePayment(payment.id, payment.amount);
      return "capture requested";
    }
    case "payment.failed": {
      if (!payment?.order_id) return "ignored: no order";
      await repo.recordPaymentFailure({
        providerOrderId: payment.order_id,
        paymentId: payment.id,
        code: payment.error_code ?? "PAYMENT_FAILED",
        description: payment.error_description ?? "Payment failed",
      });
      return "failure recorded";
    }
    case "refund.processed": {
      const refund = e.payload?.refund?.entity;
      if (!refund) return "ignored: no refund";
      await repo.markPaymentRefunded(refund.id);
      return "refund recorded";
    }
    default:
      return "ignored";
  }
}
